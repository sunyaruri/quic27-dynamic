# QUIC Simulator Web Panel - User Guide

Complete guide for starting and using the QUIC Simulator Web GUI.

---

## Prerequisites

### System Requirements
- Linux OS (Ubuntu 20.04+ recommended)
- Docker & Docker Compose installed
- Python 3.8+ with pip
- Web browser (Chrome/Firefox recommended)

### Install Dependencies
```bash
# Install Python dependencies
cd /home/ross/hafid/research26/quic27/web-panel
pip3 install -r requirements.txt

# Verify Docker is running
docker info
```

---

## Starting the Web Panel

### Method 1: Direct Python (Recommended for Development)
```bash
cd /home/ross/hafid/research26/quic27/web-panel
python3 app.py
```

The web panel will start on `http://localhost:8080`

### Method 2: Using Systemd Service
```bash
# Copy service file (if not already done)
sudo cp /home/ross/hafid/research26/quic27/web-panel.service /etc/systemd/system/
sudo systemctl daemon-reload

# Start service
sudo systemctl start web-panel
sudo systemctl enable web-panel  # Auto-start on boot

# Check status
sudo systemctl status web-panel
```

### Method 3: Background with nohup
```bash
cd /home/ross/hafid/research26/quic27/web-panel
nohup python3 app.py > web-panel.log 2>&1 &
echo $! > web-panel.pid  # Save PID for later
```

---

## Accessing the GUI

### Local Access
Open browser and navigate to:
```
http://localhost:8080
```

### Remote Access (if running on server)
```
http://<server-ip>:8080
```

**Note:** For remote access, ensure firewall allows port 8080:
```bash
sudo ufw allow 8080/tcp
```

---

## Login

### Default Credentials
- **Password:** `quic123`

### Change Password
Edit `/home/ross/hafid/research26/quic27/web-panel/.env`:
```bash
WEB_PANEL_PASSWORD=your_new_password
SESSION_SECRET=your_random_secret_key
```

Then restart the web panel.

---

## Using the Agriculture Scenario

### Step-by-Step Guide

#### 1. Login
- Open `http://localhost:8080`
- Enter password: `quic123`
- Click **Login**

#### 2. Select Agriculture Scenario
- From **"Scenario Type"** dropdown, select:
  ```
  🏆 Agriculture Handover (WiFi→4G)
  ```

#### 3. Configure Parameters
The LSTM Training Data panel will appear automatically.

**ISP0 (WiFi) Settings:**
| Parameter | Default | Description |
|-----------|---------|-------------|
| WiFi Delay | 2ms | WiFi link latency |
| WiFi Bandwidth | 50Mbps | WiFi link speed |
| Queue Size | 100 | Packet queue size |

**ISP1 (4G) Settings:**
| Parameter | Default | Description |
|-----------|---------|-------------|
| 4G Delay | 50ms | 4G link latency |
| 4G Bandwidth | 10Mbps | 4G link speed |

**Handover Settings:**
| Parameter | Default | Description |
|-----------|---------|-------------|
| Signal-Based | ✓ | Use RSSI-based handover |
| RSSI Threshold | -85 dBm | Handover trigger level |
| Time Cutoff | 100s | Alternative time-based trigger |

**Mobility Settings:**
| Parameter | Default | Description |
|-----------|---------|-------------|
| Tractor Speed | 5 m/s | Movement speed |
| Path Loss | 3.5 | Signal attenuation factor |
| Sim Time | 300s | Total simulation duration |

#### 4. Set Client/Server Images
- **Client Image:** `agri-sensor`
- **Server Image:** `agri-gateway`

#### 5. Start Simulation
Click **"Start Simulation"** button

Wait for containers to build and start (first run takes longer).

#### 6. Monitor Progress

**Container Status Panel:**
- Shows topology diagram with client, sim, sim-1, server
- Green = running, Red = stopped

**Logs Panel:**
- View real-time logs from client, server, sim, sim-1
- Click tabs to switch between containers

**LSTM Training Data Panel:**
- Shows samples collected count
- Shows handover events detected
- Updates in real-time during simulation

#### 7. Stop Simulation
Click **"Stop Simulation"** button when done.

---

## Downloading Training Data

### Via GUI
1. After simulation completes, check LSTM panel
2. Click **"Download Training Data"** button
3. CSV file will download to your browser

### Via Command Line
```bash
# List training data files
ls -la /home/ross/hafid/research26/quic27/logs/lstm-data/

# Copy to current directory
cp /home/ross/hafid/research26/quic27/logs/lstm-data/training_signal.csv ./

# Or download via API
curl -H "Authorization: Bearer <token>" \
  http://localhost:8080/api/lstm/download/training_signal.csv \
  -o training_data.csv
```

---

## Analyzing Training Data

### Via GUI
1. Click **"Analyze Data"** button in LSTM panel
2. View statistics: sample count, handover events, data quality

### Via Command Line
```bash
cd /home/ross/hafid/research26/quic27

# Run analysis script
python3 analysis/analyze_training_data.py \
  --input logs/lstm-data/training_signal.csv \
  --output analysis/results.json

# View results
cat analysis/results.json
```

---

## Troubleshooting

### Web Panel Won't Start
```bash
# Check if port 8080 is in use
sudo lsof -i :8080

# Kill existing process or change port
# Edit web-panel/.env and set:
WEB_PANEL_PORT=8081
```

### Docker Permission Denied
```bash
# Add user to docker group
sudo usermod -aG docker $USER
# Logout and login again
```

### Scenario Not in Dropdown
```bash
# Verify agriculture-handover exists
ls /home/ross/hafid/research26/quic27/sim/scenarios/agriculture-handover/

# If missing, copy from quic27-lstm
cp -r /home/ross/hafid/research26/quic27-lstm/sim/scenarios/agriculture-handover \
  /home/ross/hafid/research26/quic27/sim/scenarios/
```

### Can't Download Training Data
```bash
# Check file permissions
ls -la /home/ross/hafid/research26/quic27/logs/lstm-data/

# Fix permissions if needed
sudo chown -R $USER:$USER /home/ross/hafid/research26/quic27/logs/
```

---

## API Reference

### Authentication
All API endpoints (except login) require Bearer token:
```bash
curl -H "Authorization: Bearer <token>" http://localhost:8080/api/status
```

### Key Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/login` | POST | Authenticate and get token |
| `/api/status` | GET | Get container statuses |
| `/api/start` | POST | Start simulation |
| `/api/stop` | POST | Stop simulation |
| `/api/lstm/status` | GET | Get training data status |
| `/api/lstm/download/{file}` | GET | Download training data |

### Example API Usage
```bash
# Login and get token
TOKEN=$(curl -s -X POST http://localhost:8080/api/login \
  -H "Content-Type: application/json" \
  -d '{"password":"quic123"}' | jq -r '.token')

# Get LSTM status
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8080/api/lstm/status

# Download training data
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8080/api/lstm/download/training_signal.csv \
  -o my_training_data.csv
```

---

## File Locations

| Type | Path |
|------|------|
| Web Panel App | `/quic27/web-panel/app.py` |
| Frontend Files | `/quic27/web-panel/static/` |
| Training Data | `/quic27/logs/lstm-data/` |
| Container Logs | `/quic27/logs/{client,server,sim,sim-1}/` |
| Configuration | `/quic27/web-panel/.env` |

---

## Quick Reference

### Start Everything
```bash
cd /home/ross/hafid/research26/quic27/web-panel
python3 app.py &
# Open http://localhost:8080
```

### Run Agriculture Simulation
1. Select `🏆 Agriculture Handover (WiFi→4G)`
2. Set Client: `agri-sensor`, Server: `agri-gateway`
3. Click Start
4. Wait ~5 minutes
5. Download training data

### Stop Everything
```bash
# Stop web panel
pkill -f "python3 app.py"

# Stop Docker containers
cd /home/ross/hafid/research26/quic27
docker compose down
```

---

**Last Updated:** February 16, 2026
