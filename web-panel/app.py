#!/usr/bin/env python3
"""
QUIC Network Simulator - Web Control Panel
FastAPI backend for managing QUIC simulator experiments
"""

import os
import asyncio
import subprocess
import json
import secrets
import logging
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import List, Dict, Any

# Configure logging
LOG_DIR = Path(__file__).parent
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    handlers=[logging.FileHandler(LOG_DIR / "web-panel.log"), logging.StreamHandler()],
)
logger = logging.getLogger(__name__)

import docker
from fastapi import (
    FastAPI,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
    status,
    Depends,
    Request,
)
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, JSONResponse, FileResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from passlib.context import CryptContext
from dotenv import load_dotenv

from log_lines import iter_log_lines
from topology import load_topology, save_topology, scenario_types, write_compose

# Load environment variables
load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

# Configuration
WEB_PANEL_PASSWORD = os.getenv("WEB_PANEL_PASSWORD", "quic123")
WEB_PANEL_PORT = int(os.getenv("WEB_PANEL_PORT", "8080"))
SESSION_SECRET = os.getenv("SESSION_SECRET", secrets.token_hex(32))
SESSION_EXPIRE_MINUTES = int(os.getenv("SESSION_EXPIRE_MINUTES", "120"))

# Docker configuration
COMPOSE_PROJECT = "quic27"
BASE_DIR = Path(__file__).resolve().parent.parent
TOPOLOGY_FILE = BASE_DIR / "logs" / "topology.json"
ACTIVE_COMPOSE_FILE = BASE_DIR / ".active-compose.yml"

# Container names
def container_names() -> List[str]:
    return ["client", "server"] + [node["id"] for node in load_topology(TOPOLOGY_FILE, BASE_DIR)["nodes"]]

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Session storage (simple in-memory for single-user)
sessions: Dict[str, datetime] = {}

# FastAPI app
app = FastAPI(title="QUIC Simulator Control Panel", version="1.0.0")

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins (configure properly for production)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files
static_dir = Path(__file__).parent.resolve() / "static"
app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")

# Docker client
try:
    docker_client = docker.from_env()
    docker_client.ping()
    logger.info("Docker connection established successfully")
except Exception as e:
    logger.error(f"Failed to connect to Docker: {e}")
    docker_client = None

# Active log streaming connections
active_log_streams: Dict[str, List[WebSocket]] = {}


# Models
class LoginRequest(BaseModel):
    password: str


class StartRequest(BaseModel):
    scenario0: str = "simple-p2p --delay=1ms --bandwidth=10Mbps --queue=2"
    scenario1: str = "simple-p2p --delay=1ms --bandwidth=50Mbps --queue=2"
    client_params: str = ""
    server_params: str = ""
    client: str = "my-quic-client"
    server: str = "my-quic-server"


# Authentication helpers
def verify_password(plain_password: str) -> bool:
    """Verify password against stored hash"""
    # For simple deployment, support both plain text and hashed
    if pwd_context.identify(WEB_PANEL_PASSWORD):
        return pwd_context.verify(plain_password, WEB_PANEL_PASSWORD)
    return plain_password == WEB_PANEL_PASSWORD


def create_session_token() -> str:
    """Create a new session token"""
    return secrets.token_urlsafe(32)


def verify_session_token(token: str) -> bool:
    """Verify session token is valid"""
    if token not in sessions:
        return False
    # Check expiration
    if datetime.now() > sessions[token]:
        del sessions[token]
        return False
    return True


async def require_auth(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> bool:
    """Check if request is authenticated - Dependency for FastAPI"""
    if not credentials or not credentials.credentials:
        logger.warning("Auth failed: No credentials provided")
        raise HTTPException(status_code=401, detail="Invalid token")
    token = credentials.credentials
    logger.info(f"Auth attempt with token length: {len(token)}")
    if not verify_session_token(token):
        logger.warning(f"Auth failed: Token invalid or expired (length: {len(token)})")
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    logger.info("Auth successful")
    return True


# Helper functions
def container_status(name: str, info: Dict[str, Any] | None) -> Dict[str, Any]:
    """Shape one entry of Docker's container list the way the frontend expects"""
    if info is None:
        return {
            "name": name,
            "status": "not_found",
            "state": "not_created",
            "id": None,
            "image": None,
            "ip_addresses": [],
        }
    ip_addresses = []
    if info["State"] == "running":
        for net in (info.get("NetworkSettings") or {}).get("Networks", {}).values():
            if net.get("IPAddress"):
                ip_addresses.append(f"{net['IPAddress']} (IPv4)")
            if net.get("GlobalIPv6Address"):
                ip_addresses.append(f"{net['GlobalIPv6Address']} (IPv6)")
    return {
        "name": name,
        "status": info["State"],
        "state": "running" if info["State"] == "running" else "stopped",
        "id": info["Id"][:12],
        "image": info["Image"],
        "ip_addresses": ip_addresses,
    }


def get_all_statuses() -> Dict[str, Any]:
    """Get status of all simulator containers with a single Docker API call"""
    try:
        found = {
            c["Names"][0].lstrip("/"): c for c in docker_client.api.containers(all=True)
        }
        entries = [container_status(name, found.get(name)) for name in container_names()]
    except Exception as e:
        entries = [
            {
                "name": name,
                "status": "error",
                "state": "error",
                "error": str(e),
                "id": None,
                "image": None,
                "ip_addresses": [],
            }
            for name in container_names()
        ]
    return {"containers": entries, "timestamp": datetime.now().isoformat()}


def get_network_status() -> Dict[str, Any]:
    """Get status of the simulator's Docker networks with a single API call"""
    networks = ["leftnet0", "rightnet0", "leftnet1", "rightnet1"]
    topology = load_topology(TOPOLOGY_FILE, BASE_DIR)
    for lane in ("wifi", "cellular"):
        count = sum(1 for node in topology["nodes"] if node["lane"] == lane and node["id"] not in ("sim", "sim-1"))
        networks.extend(f"web-{lane}-{index}" for index in range(count))
    try:
        existing = {n["Name"]: n for n in docker_client.api.networks()}
    except Exception as e:
        return {net: {"status": "error", "error": str(e)} for net in networks}
    result = {}
    for net in networks:
        info = existing.get(f"{COMPOSE_PROJECT}_{net}")
        result[net] = (
            {"status": "exists", "id": info["Id"][:12]}
            if info
            else {"status": "not_found"}
        )
    return result


# ponytail: one reader thread + unbounded queue per open log websocket; share one reader
# per container and bound the queue if there are many viewers or very chatty containers.
LOG_STREAM_TAIL = 100


async def stream_logs(container_name: str, websocket: WebSocket):
    """Push a container's logs to the websocket without blocking the event loop"""
    import threading

    logger.info(f"Starting log stream for container: {container_name}")
    try:
        container = await asyncio.to_thread(
            docker_client.containers.get, container_name
        )
    except docker.errors.NotFound:
        logger.error(f"Container {container_name} not found")
        await websocket.send_text(
            json.dumps(
                {"type": "error", "message": f"Container {container_name} not found"}
            )
        )
        return
    if container.status != "running":
        await websocket.send_text(
            json.dumps(
                {
                    "type": "error",
                    "message": f"Container {container_name} is not running",
                }
            )
        )
        return

    stream = await asyncio.to_thread(
        container.logs, stream=True, follow=True, timestamps=True, tail=LOG_STREAM_TAIL
    )
    loop = asyncio.get_running_loop()
    lines: asyncio.Queue = asyncio.Queue()

    def read_stream():
        # The blocking socket reads live in this thread; stream.close() ends the loop.
        try:
            for line in iter_log_lines(stream):
                loop.call_soon_threadsafe(lines.put_nowait, line)
        finally:
            loop.call_soon_threadsafe(lines.put_nowait, None)

    async def forward():
        while (line := await lines.get()) is not None:
            if line.strip():
                await websocket.send_text(
                    json.dumps({"type": "log", "line": line.strip()})
                )

    async def until_disconnect():
        while (await websocket.receive())["type"] != "websocket.disconnect":
            pass

    threading.Thread(target=read_stream, daemon=True).start()
    tasks = [asyncio.create_task(forward()), asyncio.create_task(until_disconnect())]
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        stream.close()


async def run_compose_command(
    command: List[str], env: Dict[str, str]
) -> Dict[str, Any]:
    """Run a docker compose command"""
    try:
        if command[:2] == ["docker", "compose"] and ACTIVE_COMPOSE_FILE.exists():
            command = command[:2] + ["-f", str(ACTIVE_COMPOSE_FILE)] + command[2:]
        full_env = os.environ.copy()
        full_env.update(env)

        process = await asyncio.create_subprocess_exec(
            *command,
            cwd=BASE_DIR,
            env=full_env,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        stdout, stderr = await process.communicate()

        return {
            "success": process.returncode == 0,
            "stdout": stdout.decode("utf-8", errors="replace"),
            "stderr": stderr.decode("utf-8", errors="replace"),
            "returncode": process.returncode,
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "stdout": "",
            "stderr": "",
        }


# Routes
@app.get("/", response_class=HTMLResponse)
async def index():
    """Serve the main dashboard page"""
    html_path = Path(__file__).parent.resolve() / "static" / "index.html"
    return HTMLResponse(content=html_path.read_text())


@app.get("/static/style.css")
async def style_css():
    """Serve CSS file"""
    css_path = Path(__file__).parent.resolve() / "static" / "style.css"
    return FileResponse(css_path, media_type="text/css")


@app.get("/static/app.js")
async def app_js():
    """Serve JavaScript file"""
    js_path = Path(__file__).parent.resolve() / "static" / "app.js"
    return FileResponse(js_path, media_type="application/javascript")


@app.post("/api/login")
async def login(request: LoginRequest):
    """Authenticate and return session token"""
    logger.info("Login attempt received")
    if verify_password(request.password):
        token = create_session_token()
        sessions[token] = datetime.now() + timedelta(minutes=SESSION_EXPIRE_MINUTES)
        logger.info(f"Login successful, token length: {len(token)}")
        logger.info(f"Active sessions: {len(sessions)}")
        return {"success": True, "token": token, "expires": SESSION_EXPIRE_MINUTES}
    logger.warning("Login failed: Invalid password")
    return JSONResponse(
        status_code=status.HTTP_401_UNAUTHORIZED,
        content={"success": False, "error": "Invalid password"},
    )


@app.get("/api/status")
def get_status(depends: bool = Depends(require_auth)):
    """Get current status of all containers and networks"""

    return {
        "containers": get_all_statuses(),
        "networks": get_network_status(),
        "timestamp": datetime.now().isoformat(),
    }


@app.get("/api/topology")
def get_topology(depends: bool = Depends(require_auth)):
    return {
        "topology": load_topology(TOPOLOGY_FILE, BASE_DIR),
        "scenarios": scenario_types(BASE_DIR),
        "protocol": "IPv4",
    }


@app.put("/api/topology")
async def update_topology(request: Request, depends: bool = Depends(require_auth)):
    try:
        topology = save_topology(TOPOLOGY_FILE, await request.json(), BASE_DIR)
    except (ValueError, TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"success": True, "topology": topology}


@app.post("/api/start")
async def start_simulation(
    request: StartRequest, depends: bool = Depends(require_auth)
):
    """Start the simulation: compose down, then build and recreate its containers."""
    if docker_client is None:
        logger.error("Cannot start: Docker client not available")
        return {"success": False, "error": "Docker connection not available"}

    topology = load_topology(TOPOLOGY_FILE, BASE_DIR)
    legacy_scenarios = {"scenario0": "sim", "scenario1": "sim-1"}
    if any(field in request.model_fields_set for field in legacy_scenarios):
        for field, node_id in legacy_scenarios.items():
            if field in request.model_fields_set:
                next(node for node in topology["nodes"] if node["id"] == node_id)["command"] = getattr(request, field)
        try:
            topology = save_topology(TOPOLOGY_FILE, topology, BASE_DIR)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    logger.info("Starting simulation with %d simulator nodes", len(topology["nodes"]))

    # Prepare environment
    env = {
        "CLIENT": request.client,
        "SERVER": request.server,
        "CLIENT_PARAMS": request.client_params if request.client_params else "",
        "SERVER_PARAMS": request.server_params if request.server_params else "",
    }

    steps_completed = []
    errors = []

    # Compose rebuilds changed simulator source so new routing code reaches the image.
    logger.info("Stopping old containers...")
    down_result = await run_compose_command(
        ["docker", "compose", "-p", COMPOSE_PROJECT, "down", "--remove-orphans"], {}
    )
    if down_result["success"]:
        steps_completed.append("✓ Old containers removed")
    else:
        errors.append(
            f"Warning: down command had issues: {down_result.get('stderr', '')}"
        )

    logs_dir = BASE_DIR / "logs"
    for subdir in container_names():
        (logs_dir / subdir).mkdir(parents=True, exist_ok=True)
    steps_completed.append("✓ Logs directories created")

    write_compose(ACTIVE_COMPOSE_FILE, BASE_DIR, topology)

    logger.info("Starting containers with docker compose up...")
    start_result = await run_compose_command(
        ["docker", "compose", "-p", COMPOSE_PROJECT, "up", "-d", "--build"], env
    )

    if not start_result["success"]:
        logger.error(f"Start failed: {start_result}")
        return {
            "success": False,
            "error": "Failed to start containers",
            "steps": steps_completed,
            "errors": errors + [start_result.get("stderr", "Unknown error")],
        }

    steps_completed.append("Containers started")
    logger.info("Simulation started successfully")

    return {
        "success": True,
        "message": "Simulation started successfully",
        "steps": steps_completed,
        "errors": errors if errors else None,
        "config": {
            "client": request.client,
            "server": request.server,
            "topology": topology,
        },
        "status": await asyncio.to_thread(get_all_statuses),
    }


@app.post("/api/stop")
async def stop_simulation(depends: bool = Depends(require_auth)):
    """Stop the running simulation"""

    if docker_client is None:
        return {"success": False, "error": "Docker connection not available"}

    logger.info("Stopping simulation...")
    result = await stop_simulation_func()
    logger.info(f"Stop result: {result}")
    return result


async def stop_simulation_func() -> Dict[str, Any]:
    """Internal function to stop simulation without auth check"""
    result = await run_compose_command(
        ["docker", "compose", "-p", COMPOSE_PROJECT, "down", "--remove-orphans"],
        {},
    )

    if result["success"]:
        logger.info("Simulation stopped successfully")
        return {
            "success": True,
            "message": "Simulation stopped",
            "status": await asyncio.to_thread(get_all_statuses),
        }
    logger.error(f"Failed to stop: {result}")
    return {"success": False, "error": "Failed to stop", "details": result}


@app.get("/api/logs/{container_name}")
def get_logs(
    container_name: str,
    depends: bool = Depends(require_auth),
    tail: int = 100,
):
    """Get recent logs from a container"""
    logger.info(f"Fetching logs for {container_name}, tail={tail}")

    if container_name not in container_names():
        logger.warning(f"Unknown container requested: {container_name}")
        raise HTTPException(status_code=404, detail="Unknown container")

    try:
        container = docker_client.containers.get(container_name)
        logger.info(f"Container {container_name} status: {container.status}")

        # Get logs without timestamps first, then add them if needed
        logs = container.logs(tail=tail, timestamps=False)
        if isinstance(logs, bytes):
            logs = logs.decode("utf-8", errors="replace")

        log_lines = len(logs.split("\n")) if logs else 0
        logger.info(f"Retrieved {log_lines} log lines for {container_name}")

        return {
            "success": True,
            "logs": logs,
            "container": container_name,
            "lines": log_lines,
        }
    except docker.errors.NotFound:
        logger.error(f"Container {container_name} not found")
        return {"success": False, "error": f"Container {container_name} not found"}
    except Exception as e:
        logger.error(f"Error fetching logs for {container_name}: {e}")
        return {"success": False, "error": str(e)}


@app.websocket("/api/ws/logs/{container_name}")
async def websocket_logs(websocket: WebSocket, container_name: str):
    """WebSocket endpoint for real-time log streaming"""
    logger.info(f"WebSocket connection request for container: {container_name}")

    if container_name not in container_names():
        logger.warning(f"Unknown container requested: {container_name}")
        await websocket.close(code=1008, reason="Unknown container")
        return

    # Check auth token from query param
    token = websocket.query_params.get("token")
    if not token or not verify_session_token(token):
        logger.warning("Unauthorized WebSocket connection attempt")
        await websocket.close(code=1008, reason="Unauthorized")
        return

    await websocket.accept()
    logger.info(f"WebSocket accepted for container: {container_name}")
    active_log_streams.setdefault(container_name, []).append(websocket)

    try:
        await stream_logs(container_name, websocket)
    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for container: {container_name}")
    except Exception as e:
        logger.error(f"WebSocket error for {container_name}: {e}")
    finally:
        if websocket in active_log_streams[container_name]:
            active_log_streams[container_name].remove(websocket)
        logger.info(f"WebSocket cleanup for container: {container_name}")


# Active shell sessions
shell_sessions: Dict[str, Any] = {}


@app.websocket("/api/ws/shell/{container_name}")
async def websocket_shell(websocket: WebSocket, container_name: str):
    """WebSocket endpoint for container shell access using subprocess with docker exec"""
    logger.info(f"Shell WebSocket request for container: {container_name}")

    if container_name not in container_names():
        logger.warning(f"Unknown container requested: {container_name}")
        await websocket.close(code=1008, reason="Unknown container")
        return

    # Check auth token from query param
    token = websocket.query_params.get("token")
    if not token or not verify_session_token(token):
        logger.warning("Unauthorized shell connection attempt")
        await websocket.close(code=1008, reason="Unauthorized")
        return

    # Check if container is running
    try:
        container = docker_client.containers.get(container_name)
        if container.status != "running":
            await websocket.accept()
            await websocket.send_json(
                {"type": "error", "data": f"Container {container_name} is not running"}
            )
            await websocket.close()
            return
    except docker.errors.NotFound:
        await websocket.close(code=1008, reason="Container not found")
        return
    except Exception as e:
        logger.error(f"Error getting container: {e}")
        await websocket.close(code=1011, reason="Internal server error")
        return

    await websocket.accept()
    logger.info(f"Shell WebSocket accepted for container: {container_name}")

    session_id = str(uuid.uuid4())
    shell_sessions[session_id] = {"websocket": websocket, "container": container_name}

    proc = None
    master_fd = None
    running = True
    read_thread = None

    try:
        import pty
        import os

        # Create pseudo-terminal for proper shell interaction
        master_fd, slave_fd = pty.openpty()
        logger.info(f"PTY opened for {container_name}")

        # Start docker exec with PTY - use -it flag for interactive TTY
        cmd = ["docker", "exec", "-it", container_name, "bash", "-l"]
        proc = subprocess.Popen(
            cmd, stdin=slave_fd, stdout=slave_fd, stderr=slave_fd, close_fds=True
        )
        os.close(slave_fd)
        logger.info(f"docker exec process started: pid={proc.pid}")

        import queue as thread_queue

        output_queue = thread_queue.Queue()

        def read_from_pty():
            """Run in thread: read from PTY"""
            import select

            while running:
                try:
                    r, _, _ = select.select([master_fd], [], [], 0.1)
                    if master_fd in r:
                        try:
                            data = os.read(master_fd, 4096)
                            if data:
                                logger.info(
                                    f"Received {len(data)} bytes from {container_name}"
                                )
                                output_queue.put(data)
                            else:
                                logger.info(f"PTY closed for {container_name}")
                                break
                        except OSError:
                            break
                except Exception:
                    if not running:
                        break

        # Start read thread
        import threading

        read_thread = threading.Thread(target=read_from_pty, daemon=True)
        read_thread.start()
        logger.info(f"Read thread started for {container_name}")

        # Forward data to websocket
        async def forward_to_websocket():
            logger.info(f"Forward task starting for {container_name}")
            try:
                while running:
                    try:
                        # Use get_nowait and sleep for polling
                        data = output_queue.get_nowait()
                        logger.info(
                            f"Forwarding {len(data)} bytes to WebSocket for {container_name}"
                        )
                        await websocket.send_text(
                            data.decode("utf-8", errors="replace")
                        )
                    except thread_queue.Empty:
                        await asyncio.sleep(0.01)
                    except Exception as e:
                        logger.error(f"Forward error: {e}")
                        break
            except Exception as e:
                logger.error(f"Forward loop error: {e}")
            logger.info(f"Forward task exiting for {container_name}")

        # Receive from websocket and write to PTY
        async def receive_from_websocket():
            nonlocal running
            try:
                while running:
                    message = await websocket.receive()
                    if message.get("type") in ["disconnect", "websocket.disconnect"]:
                        break
                    data = message.get("text", "")
                    if data:
                        logger.info(f"Sending {len(data)} bytes to {container_name}")
                        os.write(master_fd, data.encode())
            except WebSocketDisconnect:
                logger.info("WebSocket disconnected")
            except Exception as e:
                logger.debug(f"WebSocket receive error: {e}")
            finally:
                running = False

        # Run tasks
        forward_task = asyncio.create_task(forward_to_websocket())
        receive_task = asyncio.create_task(receive_from_websocket())

        done, pending = await asyncio.wait(
            [forward_task, receive_task], return_when=asyncio.FIRST_COMPLETED
        )

        for task in pending:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass

    except WebSocketDisconnect:
        logger.info(f"Shell WebSocket disconnected for {container_name}")
    except Exception as e:
        logger.error(f"Shell error for {container_name}: {e}")
        import traceback

        logger.error(traceback.format_exc())
        try:
            await websocket.send_json({"type": "error", "data": str(e)})
        except:
            pass
    finally:
        running = False
        if session_id in shell_sessions:
            del shell_sessions[session_id]
        if master_fd is not None:
            try:
                os.close(master_fd)
            except:
                pass
        if proc is not None:
            try:
                proc.terminate()
                proc.wait(timeout=2)
            except:
                try:
                    proc.kill()
                except:
                    pass
        logger.info(f"Shell WebSocket cleanup for {container_name}")


@app.post("/api/logout")
async def logout(request: Request, depends: bool = Depends(require_auth)):
    """Logout and invalidate session token"""
    # Get token from Authorization header
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
        if token in sessions:
            del sessions[token]
    return {"success": True, "message": "Logged out"}


@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "ok", "timestamp": datetime.now().isoformat()}


@app.get("/api/file-logs/{log_type}")
def get_file_logs(
    log_type: str, depends: bool = Depends(require_auth), tail: int = 100
):
    """Get logs from file system (client.log, server.log, or client-server.log)"""
    if log_type not in ["client", "server", "client-server"]:
        raise HTTPException(
            status_code=400,
            detail="Invalid log type. Use 'client', 'server', or 'client-server'",
        )

    # Handle special case: client-server log is in /logs/client/server.log
    if log_type == "client-server":
        log_path = BASE_DIR / "logs" / "client" / "server.log"
    else:
        log_path = BASE_DIR / "logs" / log_type / f"{log_type}.log"

    try:
        if not log_path.exists():
            return {
                "success": True,
                "logs": "",
                "container": log_type,
                "lines": 0,
                "message": f"Log file not found at {log_path}",
            }

        # Read last N lines from file
        with open(log_path, "r", encoding="utf-8", errors="replace") as f:
            lines = f.readlines()
            # Get last 'tail' lines
            log_lines = lines[-tail:] if len(lines) > tail else lines
            logs = "".join(log_lines)

        return {
            "success": True,
            "logs": logs,
            "container": log_type,
            "lines": len(log_lines),
            "file_path": str(log_path),
        }
    except Exception as e:
        logger.error(f"Error reading file logs for {log_type}: {e}")
        return {"success": False, "error": str(e), "container": log_type}


@app.get("/api/debug")
async def debug_info(request: Request):
    """Debug endpoint to check request headers and session info"""
    return {
        "headers": dict(request.headers),
        "active_sessions": len(sessions),
        "client_host": request.client.host if request.client else None,
    }


# LSTM Training Data API Endpoints
@app.get("/api/lstm/status")
def get_lstm_status(depends: bool = Depends(require_auth)):
    """Get LSTM training data collection status"""
    lstm_data_dir = BASE_DIR / "logs" / "lstm-data"

    try:
        # Check for training data files
        training_files = (
            list(lstm_data_dir.glob("*.csv")) if lstm_data_dir.exists() else []
        )

        total_samples = 0
        handover_events = 0
        latest_file = None
        latest_mtime = 0

        for f in training_files:
            mtime = f.stat().st_mtime
            if mtime > latest_mtime:
                latest_mtime = mtime
                latest_file = f.name

            # Count lines (samples) in file
            try:
                with open(f, "r") as file:
                    lines = file.readlines()
                    total_samples += len(lines) - 1  # Exclude header

                    # Count handover events (last column = 1)
                    for line in lines[1:]:  # Skip header
                        parts = line.strip().split(",")
                        if len(parts) >= 7 and parts[6] == "1":
                            handover_events += 1
            except Exception as e:
                logger.warning(f"Error reading {f}: {e}")

        return {
            "success": True,
            "status": "collecting" if training_files else "waiting",
            "files": [f.name for f in training_files],
            "total_samples": total_samples,
            "handover_events": handover_events,
            "latest_file": latest_file,
            "data_directory": str(lstm_data_dir),
            "features": [
                "timestamp",
                "distance",
                "rssi",
                "rssi_trend",
                "packet_loss_rate",
                "throughput",
                "handover",
            ],
        }
    except Exception as e:
        logger.error(f"Error getting LSTM status: {e}")
        return {"success": False, "error": str(e)}


@app.get("/api/lstm/download/{filename}")
async def download_lstm_data(filename: str, depends: bool = Depends(require_auth)):
    """Download LSTM training data file"""
    lstm_data_dir = BASE_DIR / "logs" / "lstm-data"
    file_path = lstm_data_dir / filename

    # Security check: ensure file is within lstm-data directory
    try:
        file_path.resolve().relative_to(lstm_data_dir.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")

    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")

    return FileResponse(path=str(file_path), filename=filename, media_type="text/csv")


@app.post("/api/lstm/analyze")
def analyze_lstm_data(request: dict, depends: bool = Depends(require_auth)):
    """Run analysis on LSTM training data"""
    filename = request.get("filename", "training_signal.csv")
    lstm_data_dir = BASE_DIR / "logs" / "lstm-data"
    file_path = lstm_data_dir / filename

    if not file_path.exists():
        return {"success": False, "error": "File not found"}

    # Run Python analysis script
    analysis_script = BASE_DIR / "analysis" / "analyze_training_data.py"

    try:
        result = subprocess.run(
            [
                "python3",
                str(analysis_script),
                "--input",
                str(file_path),
                "--output",
                "/tmp/lstm_analysis.json",
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )

        # Read analysis results
        if os.path.exists("/tmp/lstm_analysis.json"):
            with open("/tmp/lstm_analysis.json", "r") as f:
                analysis_data = json.load(f)
            return {"success": True, "analysis": analysis_data}
        else:
            return {
                "success": False,
                "error": "Analysis script did not produce output",
                "stdout": result.stdout,
                "stderr": result.stderr,
            }
    except Exception as e:
        logger.error(f"Error analyzing LSTM data: {e}")
        return {"success": False, "error": str(e)}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=WEB_PANEL_PORT)
