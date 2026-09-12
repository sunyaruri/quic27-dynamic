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

# Load environment variables
load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

# Configuration
WEB_PANEL_PASSWORD = os.getenv("WEB_PANEL_PASSWORD", "quic123")
WEB_PANEL_PORT = int(os.getenv("WEB_PANEL_PORT", "8080"))
SESSION_SECRET = os.getenv("SESSION_SECRET", secrets.token_hex(32))
SESSION_EXPIRE_MINUTES = int(os.getenv("SESSION_EXPIRE_MINUTES", "120"))

# Docker configuration
COMPOSE_PROJECT = "quic27"
BASE_DIR = Path(__file__).parent.parent
COMPOSE_FILE = BASE_DIR / "docker-compose.yml"

# Container names
CONTAINERS = ["client", "server", "sim", "sim-1", "sim2", "client0"]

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
active_log_streams: Dict[str, List[WebSocket]] = {c: [] for c in CONTAINERS}


# Models
class LoginRequest(BaseModel):
    password: str


class StartRequest(BaseModel):
    scenario0: str = "simple-p2p --delay=1ms --bandwidth=10Mbps --queue=2"
    scenario1: str = "simple-p2p --delay=1ms --bandwidth=50Mbps --queue=2"
    scenario2: str = "simple-p2p --delay=1ms --bandwidth=10Mbps --queue=2"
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
def get_container_status(container_name: str) -> Dict[str, Any]:
    """Get status of a specific container"""
    try:
        container = docker_client.containers.get(container_name)

        # Get IP addresses from container networks
        ip_addresses = []
        if container.status == "running":
            try:
                networks = container.attrs.get("NetworkSettings", {}).get(
                    "Networks", {}
                )
                for network_name, network_info in networks.items():
                    ipv4 = network_info.get("IPAddress", "")
                    ipv6 = network_info.get("GlobalIPv6Address", "")
                    if ipv4:
                        ip_addresses.append(f"{ipv4} (IPv4)")
                    if ipv6:
                        ip_addresses.append(f"{ipv6} (IPv6)")
            except Exception as e:
                logger.warning(f"Failed to get IPs for {container_name}: {e}")

        return {
            "name": container_name,
            "status": container.status,
            "state": "running" if container.status == "running" else "stopped",
            "id": container.short_id,
            "image": container.image.tags[0] if container.image.tags else "unknown",
            "ip_addresses": ip_addresses,
        }
    except docker.errors.NotFound:
        return {
            "name": container_name,
            "status": "not_found",
            "state": "not_created",
            "id": None,
            "image": None,
            "ip_addresses": [],
        }
    except Exception as e:
        return {
            "name": container_name,
            "status": "error",
            "state": "error",
            "error": str(e),
            "id": None,
            "image": None,
            "ip_addresses": [],
        }


def get_all_statuses() -> Dict[str, Any]:
    """Get status of all simulator containers"""
    return {
        "containers": [get_container_status(c) for c in CONTAINERS],
        "timestamp": datetime.now().isoformat(),
    }


def get_network_status() -> Dict[str, Any]:
    """Get status of Docker networks"""
    networks = [
        "leftnet0",
        "rightnet0",
        "leftnet1",
        "rightnet1",
        "leftnet2",
        "rightnet2",
    ]
    result = {}
    for net in networks:
        try:
            network = docker_client.networks.get(f"{COMPOSE_PROJECT}_{net}")
            result[net] = {
                "status": "exists",
                "id": network.short_id,
                "containers": list(network.containers.keys()),
            }
        except docker.errors.NotFound:
            result[net] = {"status": "not_found"}
        except Exception as e:
            result[net] = {"status": "error", "error": str(e)}
    return result


async def stream_logs(container_name: str, websocket: WebSocket):
    """Stream logs from a container"""
    logger.info(f"Starting log stream for container: {container_name}")
    try:
        container = docker_client.containers.get(container_name)
        logger.info(f"Container {container_name} status: {container.status}")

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

        # Stream logs - run in thread pool since docker is blocking
        loop = asyncio.get_event_loop()

        def log_generator():
            try:
                for line in container.logs(stream=True, follow=True, timestamps=True):
                    if isinstance(line, bytes):
                        line = line.decode("utf-8", errors="replace")
                    yield line
            except Exception as e:
                logger.error(f"Error reading logs: {e}")
                yield None

        for line in log_generator():
            if line is None:
                break
            try:
                await websocket.send_text(
                    json.dumps({"type": "log", "line": line.strip()})
                )
            except Exception as e:
                logger.warning(f"WebSocket send error: {e}")
                break

    except docker.errors.NotFound:
        logger.error(f"Container {container_name} not found")
        await websocket.send_text(
            json.dumps(
                {"type": "error", "message": f"Container {container_name} not found"}
            )
        )
    except Exception as e:
        logger.error(f"Error in stream_logs: {e}")
        await websocket.send_text(json.dumps({"type": "error", "message": str(e)}))


async def run_compose_command(
    command: List[str], env: Dict[str, str]
) -> Dict[str, Any]:
    """Run a docker compose command"""
    try:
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
async def get_status(depends: bool = Depends(require_auth)):
    """Get current status of all containers and networks"""

    return {
        "containers": get_all_statuses(),
        "networks": get_network_status(),
        "timestamp": datetime.now().isoformat(),
    }


@app.post("/api/start")
async def start_simulation(
    request: StartRequest, depends: bool = Depends(require_auth)
):
    """Start the simulation - matching run.sh behavior exactly"""
    if docker_client is None:
        logger.error("Cannot start: Docker client not available")
        return {"success": False, "error": "Docker connection not available"}

    logger.info(f"Starting simulation with config: {request.dict()}")

    # Prepare environment
    env = {
        "CLIENT": request.client,
        "SERVER": request.server,
        "SCENARIO0": request.scenario0,
        "SCENARIO1": request.scenario1,
        "SCENARIO2": request.scenario2,
        "CLIENT_PARAMS": request.client_params if request.client_params else "",
        "SERVER_PARAMS": request.server_params if request.server_params else "",
    }

    steps_completed = []
    errors = []

    # Step 1: Restart Docker service FIRST (like run.sh does)
    logger.info("Step 1: Restarting Docker service...")
    steps_completed.append("Restarting Docker service...")
    restart_result = await asyncio.create_subprocess_exec(
        "sudo",
        "service",
        "docker",
        "restart",
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    await restart_result.wait()
    # Wait for Docker to be ready after restart
    await asyncio.sleep(3)
    steps_completed.append("✓ Docker service restarted")

    # Step 2: Check if Docker is running after restart
    try:
        docker_client.ping()
        steps_completed.append("✓ Docker is running")
    except Exception as e:
        errors.append(f"Docker is not running after restart: {e}")
        return {
            "success": False,
            "error": "Docker failed to start after restart",
            "steps": steps_completed,
            "errors": errors,
        }

    # Step 3: Stop and remove old containers
    logger.info("Step 3: Stopping old containers...")
    down_result = await run_compose_command(
        ["docker", "compose", "-p", COMPOSE_PROJECT, "down", "--remove-orphans"], {}
    )
    if down_result["success"]:
        steps_completed.append("✓ Old containers removed")
    else:
        errors.append(
            f"Warning: down command had issues: {down_result.get('stderr', '')}"
        )

    # Step 4: Prune networks
    logger.info("Step 4: Pruning Docker networks...")
    prune_result = await run_compose_command(["docker", "network", "prune", "-f"], {})
    if prune_result["success"]:
        steps_completed.append("✓ Networks pruned")
    else:
        errors.append(
            f"Warning: network prune had issues: {prune_result.get('stderr', '')}"
        )

    # Step 5: Check and build missing images (like run.sh does)
    images_needed = {
        "quic-network-simulator:local": "sim",
        "quic-network-simulator-sim1:local": "sim-1",
        "quic-network-simulator-sim2:local": "sim2",
        request.client: "client",
        "client0:local": "client0",
        request.server: "server",
    }

    existing_images = [
        img.tags[0] if img.tags else "" for img in docker_client.images.list()
    ]
    for image_name, service in images_needed.items():
        if image_name not in existing_images:
            logger.info(f"Building missing image: {image_name} ({service})")
            build_result = await run_compose_command(
                ["docker", "compose", "-p", COMPOSE_PROJECT, "build", service], env
            )
            if build_result["success"]:
                steps_completed.append(f"Built {image_name}")
            else:
                errors.append(f"Failed to build {image_name}")
                return {
                    "success": False,
                    "error": f"Failed to build {image_name}",
                    "steps": steps_completed,
                    "errors": errors,
                }

    # Step 6: Create logs directories
    logger.info("Step 6: Creating logs directories...")
    logs_dir = BASE_DIR / "logs"
    for subdir in ["client", "server", "sim", "sim-1", "sim2", "client0"]:
        (logs_dir / subdir).mkdir(parents=True, exist_ok=True)
    steps_completed.append("✓ Logs directories created")

    # Step 7: Start containers with docker compose up
    logger.info("Step 7: Starting containers with docker compose up...")
    start_result = await run_compose_command(
        ["docker", "compose", "-p", COMPOSE_PROJECT, "up", "-d"], env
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

    # Wait for containers to initialize
    await asyncio.sleep(2)

    return {
        "success": True,
        "message": "Simulation started successfully",
        "steps": steps_completed,
        "errors": errors if errors else None,
        "config": {
            "client": request.client,
            "server": request.server,
            "scenario0": request.scenario0,
            "scenario1": request.scenario1,
            "scenario2": request.scenario2,
        },
        "status": get_all_statuses(),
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
            "status": get_all_statuses(),
        }
    logger.error(f"Failed to stop: {result}")
    return {"success": False, "error": "Failed to stop", "details": result}


@app.get("/api/logs/{container_name}")
async def get_logs(
    container_name: str,
    depends: bool = Depends(require_auth),
    tail: int = 100,
):
    """Get recent logs from a container"""
    logger.info(f"Fetching logs for {container_name}, tail={tail}")

    if container_name not in CONTAINERS:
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

    if container_name not in CONTAINERS:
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
    active_log_streams[container_name].append(websocket)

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

    if container_name not in CONTAINERS:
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


@app.get("/api/scenarios")
async def get_scenarios(depends: bool = Depends(require_auth)):
    """Get available scenario presets"""

    scenarios = [
        {
            "name": "Fast - Low Latency",
            "scenario0": "simple-p2p --delay=1ms --bandwidth=10Mbps --queue=2",
            "scenario1": "simple-p2p --delay=1ms --bandwidth=50Mbps --queue=2",
            "scenario2": "simple-p2p --delay=1ms --bandwidth=10Mbps --queue=2",
        },
        {
            "name": "Slow - High Latency",
            "scenario0": "simple-p2p --delay=100ms --bandwidth=1Mbps --queue=10",
            "scenario1": "simple-p2p --delay=50ms --bandwidth=5Mbps --queue=10",
            "scenario2": "simple-p2p --delay=50ms --bandwidth=5Mbps --queue=10",
        },
        {
            "name": "Packet Loss",
            "scenario0": "drop-rate --rate=0.01",
            "scenario1": "drop-rate --rate=0.05",
            "scenario2": "drop-rate --rate=0.01",
        },
        {
            "name": "Cross Traffic (TCP)",
            "scenario0": "tcp-cross-traffic --delay=50ms --bandwidth=10Mbps --queue=10",
            "scenario1": "tcp-cross-traffic --delay=50ms --bandwidth=10Mbps --queue=10",
            "scenario2": "tcp-cross-traffic --delay=50ms --bandwidth=10Mbps --queue=10",
        },
        {
            "name": "Cross Traffic (UDP)",
            "scenario0": "udp-cross-traffic --delay=50ms --bandwidth=10Mbps --queue=10",
            "scenario1": "udp-cross-traffic --delay=50ms --bandwidth=10Mbps --queue=10",
            "scenario2": "udp-cross-traffic --delay=50ms --bandwidth=10Mbps --queue=10",
        },
    ]
    return {"scenarios": scenarios}


class BuildRequest(BaseModel):
    target: str = "all"  # all, sim, client, client0, server
    go_binaries: bool = False  # If True, build Go binaries locally first


class GoBuildRequest(BaseModel):
    target: str = "all"  # all, client, client0, server


class RestartSimRequest(BaseModel):
    simulator: str  # sim, sim-1, sim2
    scenario: str


class CleanupRequest(BaseModel):
    mode: str = "stop"  # stop, down, prune, full


@app.post("/api/build")
async def build_images(request: BuildRequest, depends: bool = Depends(require_auth)):
    """Build Docker images"""
    logger.info(
        f"Building images: target={request.target}, go_binaries={request.go_binaries}"
    )

    targets = {
        "all": ["sim", "sim-1", "sim2", "client", "client0", "server"],
        "sim": ["sim", "sim-1", "sim2"],
        "client": ["client", "client0"],
        "client0": ["client0"],
        "server": ["server"],
    }

    targets_to_build = targets.get(request.target, targets["all"])

    results = []
    steps_completed = []
    errors = []

    # Step 1: Build Go binaries locally if requested
    if request.go_binaries:
        logger.info("Building Go binaries locally...")
        steps_completed.append("Building Go binaries locally...")

        # Check if Go is installed
        go_check = await asyncio.create_subprocess_exec(
            "go",
            "version",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        await go_check.wait()

        if go_check.returncode != 0:
            errors.append("Go is not installed. Skipping local binary build.")
        else:
            # Build binaries based on target
            go_targets = {
                "all": ["client", "client0", "server"],
                "client": ["client", "client0"],
                "client0": ["client0"],
                "server": ["server"],
                "sim": [],  # No Go binaries for simulators
            }
            go_targets_to_build = go_targets.get(request.target, go_targets["all"])

            for go_target in go_targets_to_build:
                if go_target == "client":
                    # Build client binaries (quic-client and quic-server)
                    logger.info(f"Building {go_target} Go binaries...")
                    for binary in ["quic-client", "quic-server"]:
                        build_result = await asyncio.create_subprocess_exec(
                            "go",
                            "build",
                            "-o",
                            binary,
                            f"{binary}.go",
                            cwd=BASE_DIR / "my-quic-client",
                            stdout=asyncio.subprocess.PIPE,
                            stderr=asyncio.subprocess.PIPE,
                        )
                        stdout, stderr = await build_result.communicate()
                        if build_result.returncode == 0:
                            steps_completed.append(f"✓ Built my-quic-client/{binary}")
                        else:
                            errors.append(
                                f"Failed to build my-quic-client/{binary}: {stderr.decode()}"
                            )

                elif go_target == "client0":
                    # Build client0 binary
                    logger.info(f"Building {go_target} Go binary...")
                    build_result = await asyncio.create_subprocess_exec(
                        "go",
                        "build",
                        "-o",
                        "quic-client",
                        "main.go",
                        cwd=BASE_DIR / "client0",
                        stdout=asyncio.subprocess.PIPE,
                        stderr=asyncio.subprocess.PIPE,
                    )
                    stdout, stderr = await build_result.communicate()
                    if build_result.returncode == 0:
                        steps_completed.append("✓ Built client0/quic-client")
                    else:
                        errors.append(
                            f"Failed to build client0/quic-client: {stderr.decode()}"
                        )

                elif go_target == "server":
                    # Build server binary
                    logger.info(f"Building {go_target} Go binary...")
                    build_result = await asyncio.create_subprocess_exec(
                        "go",
                        "build",
                        "-o",
                        "quic-server",
                        "main.go",
                        cwd=BASE_DIR / request.server,
                        stdout=asyncio.subprocess.PIPE,
                        stderr=asyncio.subprocess.PIPE,
                    )
                    stdout, stderr = await build_result.communicate()
                    if build_result.returncode == 0:
                        steps_completed.append(f"✓ Built {request.server}/quic-server")
                    else:
                        errors.append(
                            f"Failed to build {request.server}/quic-server: {stderr.decode()}"
                        )

    # Step 2: Build Docker images
    for target in targets_to_build:
        logger.info(f"Building {target}...")
        result = await run_compose_command(
            ["docker", "compose", "-p", COMPOSE_PROJECT, "build", target], {}
        )
        results.append({target: result})
        if not result["success"]:
            logger.error(f"Failed to build {target}: {result}")
            return {
                "success": False,
                "error": f"Failed to build {target}",
                "details": result,
            }

    logger.info("Build completed successfully")
    return {
        "success": True,
        "message": f"Built {', '.join(targets_to_build)} successfully",
        "results": results,
        "steps": steps_completed,
        "errors": errors if errors else None,
    }


@app.post("/api/build-go")
async def build_go_binaries(
    request: GoBuildRequest, depends: bool = Depends(require_auth)
):
    """Build Go binaries locally only (without building Docker images)"""
    logger.info(f"Building Go binaries: target={request.target}")

    steps_completed = []
    errors = []

    # Check if Go is installed
    go_check = await asyncio.create_subprocess_exec(
        "go", "version", stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
    )
    await go_check.wait()

    if go_check.returncode != 0:
        return {
            "success": False,
            "error": "Go is not installed. Please install Go to build binaries locally.",
        }

    steps_completed.append("Go is installed")

    # Build binaries based on target
    go_targets = {
        "all": ["client", "client0", "server"],
        "client": ["client", "client0"],
        "client0": ["client0"],
        "server": ["server"],
    }
    go_targets_to_build = go_targets.get(request.target, go_targets["all"])

    for go_target in go_targets_to_build:
        if go_target == "client":
            # Build client binaries (quic-client and quic-server)
            logger.info(f"Building {go_target} Go binaries...")
            for binary in ["quic-client", "quic-server"]:
                build_result = await asyncio.create_subprocess_exec(
                    "go",
                    "build",
                    "-o",
                    binary,
                    f"{binary}.go",
                    cwd=BASE_DIR / "my-quic-client",
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                stdout, stderr = await build_result.communicate()
                if build_result.returncode == 0:
                    steps_completed.append(f"✓ Built my-quic-client/{binary}")
                else:
                    errors.append(
                        f"Failed to build my-quic-client/{binary}: {stderr.decode()}"
                    )

        elif go_target == "client0":
            # Build client0 binary
            logger.info(f"Building {go_target} Go binary...")
            build_result = await asyncio.create_subprocess_exec(
                "go",
                "build",
                "-o",
                "quic-client",
                "main.go",
                cwd=BASE_DIR / "client0",
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout, stderr = await build_result.communicate()
            if build_result.returncode == 0:
                steps_completed.append("✓ Built client0/quic-client")
            else:
                errors.append(f"Failed to build client0/quic-client: {stderr.decode()}")

        elif go_target == "server":
            # Build server binary
            logger.info(f"Building {go_target} Go binary...")
            build_result = await asyncio.create_subprocess_exec(
                "go",
                "build",
                "-o",
                "quic-server",
                "main.go",
                cwd=BASE_DIR / "my-quic-server",
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout, stderr = await build_result.communicate()
            if build_result.returncode == 0:
                steps_completed.append("✓ Built my-quic-server/quic-server")
            else:
                errors.append(
                    f"Failed to build my-quic-server/quic-server: {stderr.decode()}"
                )

    logger.info("Go binary build completed")

    if errors:
        return {
            "success": True,  # Still return success if some builds worked
            "message": "Go binary build completed with some errors",
            "steps": steps_completed,
            "errors": errors,
        }

    return {
        "success": True,
        "message": "All Go binaries built successfully",
        "steps": steps_completed,
    }


@app.post("/api/restart-sim")
async def restart_simulator(
    request: RestartSimRequest, depends: bool = Depends(require_auth)
):
    """Restart a specific simulator with a new scenario"""
    logger.info(
        f"Restarting simulator {request.simulator} with scenario: {request.scenario}"
    )

    if request.simulator not in ["sim", "sim-1", "sim2"]:
        return {
            "success": False,
            "error": f"Unknown simulator: {request.simulator}. Use 'sim', 'sim-1', or 'sim2'",
        }

    steps_completed = []
    errors = []

    try:
        # Step 1: Stop the simulator container
        logger.info(f"Stopping {request.simulator}...")
        stop_result = await run_compose_command(
            ["docker", "compose", "-p", COMPOSE_PROJECT, "stop", request.simulator], {}
        )

        if stop_result["success"]:
            steps_completed.append(f"✓ Stopped {request.simulator}")
        else:
            errors.append(f"Warning: Failed to stop {request.simulator}")

        # Step 2: Update environment variable for the scenario
        env_var_map = {"sim": "SCENARIO0", "sim-1": "SCENARIO1", "sim2": "SCENARIO2"}
        env_var = env_var_map[request.simulator]

        # Step 3: Start the simulator with new scenario
        logger.info(f"Starting {request.simulator} with scenario: {request.scenario}")
        start_result = await run_compose_command(
            ["docker", "compose", "-p", COMPOSE_PROJECT, "up", "-d", request.simulator],
            {env_var: request.scenario},
        )

        if start_result["success"]:
            steps_completed.append(f"✓ Started {request.simulator} with new scenario")
        else:
            errors.append(
                f"Failed to start {request.simulator}: {start_result.get('stderr', 'Unknown error')}"
            )
            return {
                "success": False,
                "error": f"Failed to restart {request.simulator}",
                "steps": steps_completed,
                "errors": errors,
            }

        # Wait a moment for the container to initialize
        await asyncio.sleep(2)

        logger.info(f"Simulator {request.simulator} restarted successfully")
        return {
            "success": True,
            "message": f"Simulator {request.simulator} restarted successfully",
            "steps": steps_completed,
            "errors": errors if errors else None,
            "simulator": request.simulator,
            "scenario": request.scenario,
        }

    except Exception as e:
        logger.error(f"Error restarting simulator: {e}")
        return {
            "success": False,
            "error": str(e),
            "steps": steps_completed,
            "errors": errors,
        }


@app.post("/api/cleanup")
async def cleanup_resources(
    request: CleanupRequest, depends: bool = Depends(require_auth)
):
    """Clean up Docker resources - matching cleanup.sh exactly"""
    logger.info(f"Cleanup: mode={request.mode}")

    steps_completed = []
    errors = []

    if request.mode == "stop":
        # Option 1: Stop containers only
        logger.info("Stopping containers...")
        result = await run_compose_command(["docker", "compose", "stop"], {})
        if result["success"]:
            steps_completed.append("Containers stopped")
            message = "✓ Containers stopped."
        else:
            errors.append(result.get("stderr", "Failed to stop"))

    elif request.mode == "down":
        # Option 2: Stop containers and remove volumes
        logger.info("Stopping containers and removing volumes...")
        result = await run_compose_command(["docker", "compose", "down", "-v"], {})
        if result["success"]:
            steps_completed.append("Containers and volumes removed")
            message = "✓ Containers and volumes removed."
        else:
            errors.append(result.get("stderr", "Failed"))

    elif request.mode == "prune":
        # Option 3: Stop containers, remove volumes, and prune networks
        logger.info("Full cleanup with network prune...")
        result1 = await run_compose_command(["docker", "compose", "down", "-v"], {})
        if result1["success"]:
            steps_completed.append("Containers and volumes removed")
        else:
            errors.append(result1.get("stderr", ""))

        result2 = await run_compose_command(["docker", "network", "prune", "-f"], {})
        if result2["success"]:
            steps_completed.append("Networks pruned")
        else:
            errors.append(result2.get("stderr", ""))

        message = "✓ Containers, volumes, and networks removed."

    elif request.mode == "full":
        # Option 4: Full cleanup including images
        logger.info("Full cleanup including images...")
        result1 = await run_compose_command(["docker", "compose", "down", "-v"], {})
        steps_completed.append("Containers and volumes removed")

        # Remove images (ignore errors if they don't exist)
        logger.info("Removing images...")
        result2 = await run_compose_command(
            [
                "docker",
                "rmi",
                "quic-network-simulator:local",
                "quic-network-simulator-sim1:local",
                "quic-network-simulator-sim2:local",
                "my-quic-client",
                "client0:local",
                "my-quic-server",
            ],
            {},
        )
        # Image removal might fail if images don't exist, that's ok
        steps_completed.append("Image removal attempted")

        result3 = await run_compose_command(["docker", "network", "prune", "-f"], {})
        if result3["success"]:
            steps_completed.append("Networks pruned")

        message = "✓ Full cleanup complete."

    elif request.mode == "view":
        # Option 5: View current Docker resources
        logger.info("Getting current Docker resources...")

        # Get containers
        containers_result = await run_compose_command(
            ["docker", "ps", "-a", "--format", "table {{.Names}}\t{{.Status}}"], {}
        )

        # Get images
        images_result = await run_compose_command(
            [
                "docker",
                "images",
                "--format",
                "table {{.Repository}}\t{{.Tag}}\t{{.Size}}",
            ],
            {},
        )

        # Get networks
        networks_result = await run_compose_command(
            ["docker", "network", "ls", "--format", "table {{.Name}}\t{{.Driver}}"], {}
        )

        return {
            "success": True,
            "message": "Docker resources",
            "containers": containers_result.get("stdout", ""),
            "images": images_result.get("stdout", ""),
            "networks": networks_result.get("stdout", ""),
        }

    else:
        return {"success": False, "error": "Unknown cleanup mode"}

    # For non-view modes, return the result
    if not errors or all("Warning" in str(e) for e in errors):
        logger.info(f"Cleanup successful: {message}")
        return {
            "success": True,
            "message": message,
            "steps": steps_completed,
            "warnings": [e for e in errors if "Warning" in str(e)] if errors else None,
            "status": get_all_statuses(),
        }
    else:
        logger.error(f"Cleanup failed: {errors}")
        return {
            "success": False,
            "error": message,
            "steps": steps_completed,
            "errors": errors,
        }


@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "ok", "timestamp": datetime.now().isoformat()}


@app.get("/api/file-logs/{log_type}")
async def get_file_logs(
    log_type: str, depends: bool = Depends(require_auth), tail: int = 100
):
    """Get logs from file system (client.log, server.log, client0.log, or client-server.log)"""
    if log_type not in ["client", "server", "client0", "client-server"]:
        raise HTTPException(
            status_code=400,
            detail="Invalid log type. Use 'client', 'server', 'client0', or 'client-server'",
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
async def get_lstm_status(depends: bool = Depends(require_auth)):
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
async def analyze_lstm_data(request: dict, depends: bool = Depends(require_auth)):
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
