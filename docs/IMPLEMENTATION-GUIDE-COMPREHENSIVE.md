# AI-Driven MP-QUIC Implementation Guide
## Comprehensive Paper Analysis & Actionable Recommendations

**Date**: 2026-01-17
**Project**: AI-Driven Multi-Path QUIC Connection Management
**Based on**: 93 Research Papers Analysis

---

## Executive Summary

This document provides actionable implementation details for the 4-component AI-driven MP-QUIC architecture based on comprehensive analysis of 93 research papers. Each component includes specific techniques, algorithms, parameters, and evaluation metrics drawn from the literature.

**Architecture Components**:
1. **LSTM Predictor** - Forecast RTT and packet loss 5-10 seconds ahead
2. **RL Agent (DQN/PPO)** - Optimize path scheduling decisions
3. **MAB Scheduler** - Fast adaptation using UCB/Thompson Sampling
4. **QoS Router** - Application-aware routing

---

## Part 1: Critical Papers Deep Dive

### 1.1 FQ-SAT: Fuzzy Q-Learning MPQUIC Scheduler ⭐⭐⭐⭐⭐

**Paper**: "FQ-SAT: A fuzzy Q-learning-based MPQUIC scheduler for data transmission optimization"
**Publication**: Computer Communications 226-227 (2024) 107924
**DOI**: 10.1016/j.comcom.2024.107924

#### State Space Definition
```python
state_space = {
    # Path-specific metrics (per path i)
    'rtt_i': float,              # Current RTT measurement (ms)
    'throughput_i': float,       # Current throughput (Mbps)
    'loss_rate_i': float,        # Packet loss rate (0-1)
    'cwnd_i': int,              # Congestion window size (bytes)
    'ssthresh_i': int,          # Slow start threshold (bytes)

    # Aggregate metrics
    'total_throughput': float,   # Aggregate throughput
    'rtt_variance': float,       # RTT variation across paths
    'throughput_imbalance': float,  # Throughput disparity

    # Historical context
    'rtt_history': [float],     # Last N RTT measurements
    'loss_history': [float],    # Last N loss rate measurements

    # Network dynamics
    'rtt_trend': str,           # 'increasing', 'stable', 'decreasing'
    'congestion_level': str     # 'low', 'medium', 'high'
}
```

**Implementation Notes**:
- **Fuzzification**: Convert continuous metrics to linguistic variables
- **Membership Functions**: Triangular/Trapezoidal for linguistic terms
- **State discretization**: 3-5 linguistic terms per variable (low, medium, high)

#### Action Space
```python
action_space = {
    'path_selection': int,      # Select path ID (0, 1, 2, ...)
    'data_split_ratio': float,  # Fraction of data to selected path (0-1)
    'priority_weight': float,   # Priority for selected path (0-1)
}
```

**Action Options**:
- **Discrete actions**: Path selection only (simplest)
- **Continuous actions**: Data split ratios across all paths
- **Hybrid**: Path selection + priority weight

#### Reward Function
```python
def calculate_reward_fqsat(state, action, next_state):
    # Components from FQ-SAT paper
    throughput_gain = (next_state['total_throughput'] - state['total_throughput'])
    latency_penalty = -1 * (next_state['rtt_variance'] - state['rtt_variance'])

    # Fairness component (Jain's index)
    fairness = calculate_jains_fairness(next_state['per_path_throughput'])

    # Weighted combination
    reward = (
        0.5 * throughput_gain +
        0.3 * latency_penalty +
        0.2 * (fairness - 0.9)  # Penalty if fairness < 0.9
    )

    # Penalty for packet loss
    if next_state['loss_rate_i'] > 0.05:  # 5% threshold
        reward -= 10 * next_state['loss_rate_i']

    return reward
```

**Hyperparameters from Paper**:
- **Learning rate (α)**: 0.1 (adaptive via fuzzy logic)
- **Discount factor (γ)**: 0.9
- **Exploration rate (ε)**: 0.1 (dynamic)
- **Q-table size**: Depends on state discretization

#### Fuzzy Logic Implementation

**Membership Functions** (per variable):
```python
# Example: RTT fuzzification
def fuzzify_rtt(rtt_ms):
    """
    Convert RTT to linguistic variables
    Returns: {'low': 0.1, 'medium': 0.7, 'high': 0.2}
    """
    if rtt_ms < 50:
        return {'low': 1.0, 'medium': 0.0, 'high': 0.0}
    elif 50 <= rtt_ms < 150:
        # Triangular membership
        medium = (rtt_ms - 50) / 100
        return {'low': 1-medium, 'medium': medium, 'high': 0.0}
    else:
        return {'low': 0.0, 'medium': 0.5, 'high': 0.5}
```

**Fuzzy Rules for Hyperparameter Tuning**:
```
IF network_congestion IS high AND rtt_variance IS high
    THEN learning_rate IS low (0.05) AND exploration IS high (0.2)

IF network_congestion IS low AND rtt_variance IS low
    THEN learning_rate IS high (0.2) AND exploration IS low (0.05)
```

**Performance Results** (from paper):
- Single-file download time: **3.2% - 13.5% reduction**
- Multi-file download time: **up to 20.4% reduction**
- Tested in heterogeneous networks (WiFi + 4G/5G)

#### Key Implementation Insights

1. **Adaptive Hyperparameters**: Fuzzy logic dynamically adjusts α and ε
2. **State Discretization**: Balance between granularity and Q-table size
3. **Reward Shaping**: Multi-objective (throughput + latency + fairness)
4. **Exploration Strategy**: Higher exploration when network conditions change rapidly

**Our Enhancement**: Replace Q-learning with **DQN/PPO**
- **Why**: Handle continuous state spaces without discretization
- **Benefit**: Better generalization, no Q-table memory constraints
- **Approach**: Keep fuzzy logic for hyperparameter tuning, replace Q-table with neural network

---

### 1.2 CC-OLIA: Dynamic Congestion Control for MPQUIC ⭐⭐⭐⭐⭐

**Paper**: "CC-OLIA: A dynamic congestion control algorithm for multipath QUIC in mobile networks"
**Publication**: Digital Communications and Networks 11 (2025) 1181–1191
**DOI**: 10.1016/j.dcan.2024.11.017

#### Packet Loss Classification (PLC) Mechanism

**Core Idea**: Distinguish between congestion loss and random loss (wireless errors)

**Classification Algorithm**:
```python
def classify_packet_loss(state, packet_info):
    """
    Returns: 'congestion_loss' or 'random_loss'
    """

    # Feature 1: RTT trend
    rtt_trend = calculate_rtt_trend(state['rtt_history'])
    rtt_increasing = rtt_trend > THRESHOLD_RTT_INCREASE  # e.g., 10%

    # Feature 2: CWND size
    cwnd_ratio = state['cwnd_i'] / state['ssthresh_i']
    cwnd_large = cwnd_ratio > THRESHOLD_CWND_RATIO  # e.g., 0.8

    # Feature 3: Inter-arrival time jitter
    jitter = calculate_jitter(state['packet_intervals'])
    high_jitter = jitter > THRESHOLD_JITTER  # e.g., 20ms

    # Feature 4: Recent loss burst
    loss_burst = detect_loss_burst(state['loss_history'])
    consecutive_losses = loss_burst['count'] >= 3

    # Decision rules (from CC-OLIA paper)
    if rtt_increasing and cwnd_large:
        return 'congestion_loss'
    elif high_jitter and consecutive_losses:
        return 'random_loss'
    elif rtt_increasing and not high_jitter:
        return 'congestion_loss'
    else:
        # Use ML classifier (SVM/Neural Network) for ambiguous cases
        return ml_classify(packet_info, state)
```

**ML-Based Classifier** (for edge cases):
```python
# Features: [rtt_trend, cwnd_ratio, jitter, loss_burst, throughput_delta]
# Labels: 0 = random_loss, 1 = congestion_loss

from sklearn import svm

# Train on historical data
X_train, y_train = collect_labeled_loss_data()
classifier = svm.SVC(kernel='rbf', C=1.0, gamma='scale')
classifier.fit(X_train, y_train)

def ml_classify(packet_info, state):
    features = [
        state['rtt_trend_value'],
        state['cwnd_i'] / state['ssthresh_i'],
        state['jitter'],
        state['loss_burst_count'],
        state['throughput_delta']
    ]
    prediction = classifier.predict([features])[0]
    return 'congestion_loss' if prediction == 1 else 'random_loss'
```

**Integration with LSTM Predictor**:
```python
# LSTM provides proactive loss classification
predicted_loss_type = lstm_predictor.predict_loss_type(
    future_rtt=state['predicted_rtt_t+5s'],
    future_cwnd=state['predicted_cwnd_t+5s'],
    current_state=state
)

# If LSTM predicts congestion, proactively reduce CWND
if predicted_loss_type == 'congestion_loss':
    proactive_cwnd_reduction(state)
```

#### Coupled Slow-Start (CSS) Mechanism

**Core Idea**: Coordinate CWND growth across paths to avoid aggressive behavior

**Algorithm**:
```python
def coupled_slow_start(paths_state):
    """
    Coordinates slow-start across multiple paths
    """
    total_cwnd = sum(p['cwnd'] for p in paths_state)
    baseline_cwnd = INITIAL_CWND * NUM_PATHS

    for path in paths_state:
        if path['in_slow_start']:
            # Check if aggregate CWND exceeds threshold
            if total_cwnd > baseline_cwnd * CSS_THRESHOLD:  # e.g., 2x
                # Exit slow-start for ALL paths
                for p in paths_state:
                    p['ssthresh'] = p['cwnd'] * 0.7
                    p['in_slow_start'] = False
            else:
                # Continue slow-start with coupling
                growth_factor = min(1.5, CSS_THRESHOLD * baseline_cwnd / total_cwnd)
                path['cwnd'] *= growth_factor
        else:
            # Congestion avoidance phase
            path['cwnd'] += (MSS * MSS) / path['cwnd']
```

**CSS Parameters** (from paper):
- **CSS_THRESHOLD**: 2.0 (exit slow-start when total CWND > 2x baseline)
- **SSTHRESH_RATIO**: 0.7 (when exiting, set ssthresh to 70% of CWND)
- **COORDINATION_INTERVAL**: Every RTT (synchronize decisions)

#### Performance Results

**Throughput Improvements**:
- **Shared bottleneck**: +34.7% vs OLIA
- **Non-shared bottleneck**: +45.7% vs OLIA
- **Mobile networks**: +25-30% vs standard MPTCP schedulers

**Fairness**:
- Jain's fairness index: **0.92-0.96** (target >0.9)
- Better fairness than LIA and OLIA in heterogeneous scenarios

#### Implementation for Our Project

**1. Integration with RL Agent**:
```python
# RL agent action: CWND adjustment factor (0.5 to 1.5)
# PLC informs reward function
rl_action = rl_agent.select_action(state)

loss_type = classify_packet_loss(state, packet_info)
if loss_type == 'congestion_loss':
    # RL action should reduce CWND
    reward = -abs(rl_action - 0.7)  # Penalize if not reducing
else:
    # RL action can maintain or increase CWND
    reward = calculate_throughput_reward(state)
```

**2. LSTM Predictor + CSS**:
```python
# LSTM predicts when CSS should be triggered
predicted_total_cwnd = lstm_predictor.predict_cwnd(
    current_cwnds=[p['cwnd'] for p in paths],
    time_horizon='5s'
)

if predicted_total_cwnd > CSS_THRESHOLD * baseline_cwnd:
    # Proactively exit slow-start
    pre_emptive_css_exit(paths)
```

**3. QoS Router Integration**:
```python
# PLC results influence QoS routing
if loss_type == 'random_loss':
    # Path is still viable for delay-sensitive traffic
    qos_route = select_low_delay_path(paths)
else:
    # Path is congested, avoid for delay-sensitive traffic
    qos_route = select_alternative_path(paths)
```

---

### 1.3 Evaluating MPQUIC Schedulers in Dynamic Wireless Networks ⭐⭐⭐⭐⭐

**Paper**: "Evaluating MPQUIC schedulers in dynamic wireless networks"
**Publication**: Computer Networks 272 (2025) 111689
**DOI**: 10.1016/j.comnet.2025.111689

#### 3D Mobility Models

**1. Random Waypoint 3D**:
```python
def random_waypoint_3d MobilityModel:
    """
    Simulates UAV/node movement in 3D space
    """
    # Space dimensions (meters)
    x_range = (0, 1000)
    y_range = (0, 1000)
    z_range = (0, 500)  # Altitude

    # Velocity (m/s)
    v_min = 10  # 36 km/h
    v_max = 30  # 108 km/h

    # Pause time (seconds)
    pause_time = (0, 10)  # 0-10 seconds at waypoint

    # Movement model
    def update_position(current_pos, dt):
        if is_paused:
            # Check if pause time expired
            if time.time() - pause_start > pause_duration:
                is_paused = False
                target = generate_random_waypoint()
                velocity = generate_random_velocity()
            else:
                return current_pos
        else:
            # Move towards target
            direction = (target - current_pos).normalize()
            new_pos = current_pos + direction * velocity * dt

            # Check if reached target
            if distance(new_pos, target) < threshold:
                is_paused = True
                pause_start = time.time()
                pause_duration = random.uniform(*pause_time)

            return new_pos
```

**2. Reference Point Group Mobility 3D (RPGM)**:
```python
def rpgm_3d_mobility_model():
    """
    Group mobility model (e.g., fleet of UAVs)
    """
    # Group leader follows Random Waypoint 3D
    leader_position = random_waypoint_3d()

    # Group members follow leader with random offset
    for member in group_members:
        # Random offset from leader (meters)
        offset_range = 50  # 50m radius around leader

        # Add some randomness to velocity
        velocity_variance = 0.2  # 20% variance

        member_position = leader_position + random_offset
        member_velocity = leader_velocity * (1 + random.uniform(-velocity_variance, velocity_variance))
```

**3. Gauss-Markov 3D**:
```python
def gauss_markov_3d_mobility_model():
    """
    Temporally correlated movement (smooth transitions)
    """
    # Parameters
    alpha = 0.75  # Time correlation (0-1)
    mean_velocity = 20  # m/s
    velocity_std = 5  # m/s

    # Update velocity
    v_t = alpha * v_{t-1} + (1 - alpha) * mean_velocity + sqrt(1 - alpha^2) * random_normal(0, velocity_std)

    # Update direction
    theta_t = alpha * theta_{t-1} + (1 - alpha) * mean_direction + sqrt(1 - alpha^2) * random_normal(0, direction_std)

    # Update position
    x_t = x_{t-1} + v_t * cos(theta_t) * dt
    y_t = y_{t-1} + v_t * sin(theta_t) * dt
    z_t = z_{t-1} + v_z * dt
```

**Impact on Network Metrics**:
```python
# Calculate distance-dependent path loss
def calculate_path_loss(tx_pos, rx_pos, frequency=2.4e9):
    """
    Free-space path loss + shadowing
    """
    distance = euclidean_distance(tx_pos, rx_pos)

    # Free-space path loss (dB)
    fspl = 20 * log10(distance) + 20 * log10(frequency) - 147.55

    # Shadowing (log-normal)
    shadowing_std = 8  # dB
    shadowing = random_normal(0, shadowing_std)

    # Total path loss
    total_loss = fspl + shadowing

    # Calculate resulting SNR
    tx_power = 20  # dBm
    noise_floor = -90  # dBm
    snr = tx_power - total_loss - noise_floor

    # Map SNR to packet loss rate
    if snr > 20:
        loss_rate = 0.001
    elif snr > 10:
        loss_rate = 0.01
    elif snr > 5:
        loss_rate = 0.05
    else:
        loss_rate = 0.2

    return loss_rate, total_loss
```

#### Why Learning Schedulers Fail in Dynamic Conditions

**Key Finding from Paper**:
> "As network conditions become more dynamic (high mobility, rapid channel changes), learning-based schedulers (Q-ReLeS, Peekaboo) show decreased performance advantages over baseline schedulers (minRTT, BLEST)"

**Root Causes**:

1. **State Space Non-Stationarity**:
   - Trained Q-table/policy becomes outdated
   - Optimal actions change faster than learning convergence

2. **Exploration-Exploitation Dilemma**:
   - High exploration needed to track changes
   - But high exploration reduces short-term performance

3. **Training-Testing Mismatch**:
   - Models trained on static/low-dynamicity scenarios
   - Performance degrades in high-dynamicity scenarios

**Performance Degradation** (from paper):
```
Mobility Speed | Q-ReLeS vs minRTT | Peekaboo vs BLEST
---------------|-------------------|-------------------
Low (0-5 m/s)  | +12% better       | +8% better
Medium (5-15)  | +5% better        | +3% better
High (15-30)   | -2% worse         | -1% worse
```

**Our Solution: LSTM Predictor for Proactive Adaptation**

```python
# Traditional reactive RL (fails in dynamic conditions)
reactive_state = {
    'current_rtt': 120,
    'current_loss': 0.02,
    'current_throughput': 50
}
action = rl_agent.select_action(reactive_state)

# Our proactive approach (LSTM-enhanced)
predicted_state = lstm_predictor.predict(
    historical_data=last_10_seconds,
    time_horizon='5s'
)

proactive_state = {
    'current_rtt': 120,
    'predicted_rtt_t+5s': 180,  # Anticipated degradation
    'current_loss': 0.02,
    'predicted_loss_t+5s': 0.08,  # Anticipated loss increase
    'current_throughput': 50,
    'predicted_throughput_t+5s': 35  # Anticipated drop
}

# RL agent makes proactive decision
action = rl_agent.select_action(proactive_state)
# Example: Pre-emptively switch to backup path before degradation occurs
```

**Benefits**:
- **Anticipatory switching**: Switch paths BEFORE degradation
- **Reduced exploration**: LSTM predictions guide exploration
- **Faster adaptation**: Leverage temporal patterns

#### Implementation Recommendations

**1. Mobility-Aware State Representation**:
```python
state = {
    # Network metrics
    'rtt': float,
    'throughput': float,
    'loss_rate': float,

    # Mobility metrics (from 3D models)
    'velocity_magnitude': float,
    'velocity_direction': float,  # radians
    'altitude': float,
    'mobility_pattern': str,  # 'waypoint', 'group', 'gauss-markov'

    # Predicted metrics (from LSTM)
    'predicted_rtt_t+5s': float,
    'predicted_loss_t+5s': float,
    'predicted_snr_t+5s': float
}
```

**2. Dynamic Reward Function**:
```python
def calculate_dynamic_reward(state, action, next_state, mobility_params):
    # Base reward
    base_reward = calculate_base_reward(state, action, next_state)

    # Mobility-aware penalty
    velocity_penalty = -0.1 * mobility_params['velocity_magnitude'] / 30

    # Prediction accuracy bonus (if LSTM was correct)
    if state['predicted_rtt_t+5s'] is not None:
        prediction_error = abs(state['predicted_rtt_t+5s'] - next_state['rtt'])
        prediction_bonus = -0.5 * prediction_error / 100
    else:
        prediction_bonus = 0

    return base_reward + velocity_penalty + prediction_bonus
```

**3. Adaptive Learning Rate**:
```python
# Increase learning rate during high mobility
if state['velocity_magnitude'] > 20:  # High mobility
    rl_agent.learning_rate = 0.2  # Faster adaptation
else:
    rl_agent.learning_rate = 0.1  # Standard learning
```

---

### 1.4 MPR-QUIC: Partially Reliable Transmission ⭐⭐⭐⭐

**Paper**: "MPR-QUIC: Multi-path partially reliable transmission for deadline-aware video streaming"
**Publication**: DOI: 10.1016/j.sysarc.2024.103195

#### Key Concepts

**Partial Reliability**: Not all packets need to be retransmitted
- **Video frames**: I-frames (critical) vs P-frames (less critical)
- **Deadline-aware**: Packets arriving after playback deadline are useless

#### Deadline-Aware Scheduling

**Scheduler Algorithm**:
```python
def deadline_aware_scheduler(packet, paths_state, current_time):
    """
    Decides which path to use based on packet deadline
    """
    deadline = packet['playback_deadline']
    time_to_deadline = deadline - current_time

    # Estimate per-path delivery time
    for path in paths_state:
        path['estimated_delivery_time'] = (
            path['rtt'] / 2 +  # Half RTT (one-way)
            path['queueing_delay'] +
            packet['size'] / path['bandwidth']
        )

    # Filter paths that can meet deadline
    viable_paths = [
        p for p in paths_state
        if p['estimated_delivery_time'] < time_to_deadline
    ]

    if not viable_paths:
        # No path can meet deadline
        if packet['priority'] == 'critical':
            # Try anyway on fastest path
            return min(paths_state, key=lambda p: p['estimated_delivery_time'])
        else:
            # Skip transmission (partial reliability)
            return None

    # Select among viable paths
    if packet['priority'] == 'critical':
        # Minimize delay
        return min(viable_paths, key=lambda p: p['estimated_delivery_time'])
    else:
        # Balance load
        return min(viable_paths, key=lambda p: p['utilization'])
```

#### Performance Results

**Video Streaming Metrics**:
- **Rebuffering time**: Reduced by **70.3%**
- **Deadline misses**: Decreased by **60-80%**
- **Throughput**: Increased by almost **100%**
- **PSNR (video quality)**: Improved by 2-4 dB

#### Integration with Our Architecture

**1. QoS Router + MPR-QUIC**:
```python
# QoS Router classifies traffic
traffic_class = qos_router.classify_traffic(packet)
# Returns: 'interactive', 'streaming_video', 'streaming_audio', 'bulk'

if traffic_class == 'streaming_video':
    # Use MPR-QUIC deadline-aware scheduling
    selected_path = deadline_aware_scheduler(packet, paths, current_time)
elif traffic_class == 'interactive':
    # Use min-delay path
    selected_path = min(paths, key=lambda p: p['rtt'])
elif traffic_class == 'bulk':
    # Use max-throughput path
    selected_path = max(paths, key=lambda p: p['throughput'])
```

**2. LSTM Predictor for Deadline Estimation**:
```python
# LSTM predicts future path quality
predicted_rtt_t+deadline = lstm_predictor.predict_rtt(
    time_horizon=packet['time_to_deadline']
)

# Adjust scheduling based on prediction
if predicted_rtt_t+deadline > current_rtt * 1.5:
    # Path quality degrading significantly
    # Consider alternative path or reduce quality
    selected_path = select_alternative_path(paths)
```

**3. RL Agent for Dynamic Adaptation**:
```python
# RL action: priority weight adjustment
action = rl_agent.select_action({
    'packet_priority': packet['priority'],
    'time_to_deadline': time_to_deadline,
    'path_qualities': [p['estimated_delivery_time'] for p in paths]
})

# Adjust transmission strategy
if action['reduce_quality']:
    # Drop lower-priority packets to meet critical deadlines
    pass
elif action['use_redundancy']:
    # Transmit critical packets on multiple paths
    transmit_on_multiple_paths(packet, action['paths'])
```

---

## Part 2: Machine Learning Techniques Comprehensive Summary

### 2.1 Reinforcement Learning Algorithms

#### Q-Learning (FQ-SAT baseline)

**Algorithm**:
```python
# Q-table update rule
Q(s,a) ← Q(s,a) + α * [r + γ * max_a' Q(s',a') - Q(s,a)]

# Parameters
α = 0.1  # Learning rate (adaptive via fuzzy logic)
γ = 0.9  # Discount factor
ε = 0.1  # Exploration rate (adaptive)
```

**Pros**:
- Simple to implement
- Interpretable Q-table
- Convergence guarantees (under conditions)

**Cons**:
- Discrete state space only
- Q-table size explodes with high-dimensional states
- Poor generalization to unseen states

**When to Use**: Baseline comparison, low-dimensional discrete states

#### Deep Q-Network (DQN)

**Architecture**:
```python
import torch
import torch.nn as nn

class DQN(nn.Module):
    def __init__(self, state_dim, action_dim, hidden_dim=256):
        super(DQN, self).__init__()

        self.network = nn.Sequential(
            nn.Linear(state_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, action_dim)
        )

    def forward(self, state):
        return self.network(state)

# Training parameters
learning_rate = 1e-3
batch_size = 64
replay_buffer_size = 100000
target_update_frequency = 1000  # episodes
```

**Key Techniques**:

1. **Experience Replay**:
```python
class ReplayBuffer:
    def __init__(self, capacity):
        self.buffer = deque(maxlen=capacity)

    def push(self, state, action, reward, next_state, done):
        self.buffer.append((state, action, reward, next_state, done))

    def sample(self, batch_size):
        batch = random.sample(self.buffer, batch_size)
        states, actions, rewards, next_states, dones = zip(*batch)
        return (
            torch.tensor(states, dtype=torch.float32),
            torch.tensor(actions, dtype=torch.long),
            torch.tensor(rewards, dtype=torch.float32),
            torch.tensor(next_states, dtype=torch.float32),
            torch.tensor(dones, dtype=torch.bool)
        )
```

2. **Target Network**:
```python
# Update target network
if episode % target_update_frequency == 0:
    target_network.load_state_dict(policy_network.state_dict())

# Compute TD loss
q_values = policy_network(states).gather(1, actions)
next_q_values = target_network(next_states).max(1)[0].detach()
expected_q_values = rewards + gamma * next_q_values * (1 - dones)
loss = nn.functional.mse_loss(q_values, expected_q_values.unsqueeze(1))
```

3. **Double DQN** (reduces overestimation):
```python
# Use policy network to select actions, target network to evaluate
next_actions = policy_network(next_states).argmax(1)
next_q_values = target_network(next_states).gather(1, next_actions.unsqueeze(1)).squeeze(1)
```

**Hyperparameters** (from literature):
- **Learning rate**: 1e-3 to 1e-4
- **Discount factor (γ)**: 0.99
- **ε-greedy decay**: 1.0 → 0.01 over 10,000 episodes
- **Batch size**: 32-128
- **Network architecture**: 3 hidden layers, 256 units each

**Pros**:
- Handles continuous state spaces
- Generalizes to unseen states
- Proven in complex environments (Atari, robotics)

**Cons**:
- Less interpretable than Q-learning
- Requires careful hyperparameter tuning
- Training can be unstable

**When to Use**: High-dimensional state spaces, complex network conditions

#### Proximal Policy Optimization (PPO)

**Architecture**:
```python
class PPOAgent(nn.Module):
    def __init__(self, state_dim, action_dim, hidden_dim=256):
        super(PPOAgent, self).__init__()

        # Actor network (policy)
        self.actor = nn.Sequential(
            nn.Linear(state_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, action_dim),
            nn.Softmax(dim=-1)
        )

        # Critic network (value function)
        self.critic = nn.Sequential(
            nn.Linear(state_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, 1)
        )

    def forward(self, state):
        action_probs = self.actor(state)
        state_value = self.critic(state)
        return action_probs, state_value
```

**Training Algorithm**:
```python
# PPO hyperparameters
clip_epsilon = 0.2  # PPO clipping parameter
entropy_coefficient = 0.01  # Encourage exploration
value_loss_coefficient = 0.5
gae_lambda = 0.95  # Generalized Advantage Estimation

# PPO loss
def compute_ppo_loss(agent, states, actions, old_log_probs, rewards, dones):
    # Compute advantages
    advantages = compute_advantages(agent.critic, rewards, dones, gae_lambda)

    # Compute new log probs and entropy
    action_probs = agent.actor(states)
    new_log_probs = torch.log(action_probs.gather(1, actions.unsqueeze(1)))
    entropy = -(action_probs * torch.log(action_probs + 1e-10)).sum(dim=-1).mean()

    # Policy ratio
    ratio = torch.exp(new_log_probs - old_log_probs)

    # PPO clipped loss
    surr1 = ratio * advantages
    surr2 = torch.clamp(ratio, 1 - clip_epsilon, 1 + clip_epsilon) * advantages
    policy_loss = -torch.min(surr1, surr2).mean()

    # Value loss
    value_pred = agent.critic(states).squeeze()
    value_loss = nn.functional.mse_loss(value_pred, rewards)

    # Total loss
    loss = policy_loss + value_loss_coefficient * value_loss - entropy_coefficient * entropy

    return loss
```

**Hyperparameters** (from literature):
- **Learning rate**: 3e-4
- **Clip epsilon (ε)**: 0.2
- **GAE lambda (λ)**: 0.95
- **PPO epochs**: 10 (update policy 10 times per batch)
- **Batch size**: 2048
- **Entropy coefficient**: 0.01

**Pros**:
- More stable training than policy gradient methods
- Handles continuous and discrete action spaces
- Sample efficient (reuses data multiple times)

**Cons**:
- More complex than DQN
- Requires tuning of clipping parameter
- Can still be sensitive to hyperparameters

**When to Use**: Continuous action spaces, need stable training

### 2.2 Fuzzy Logic

**Implementation** (FQ-SAT style):
```python
import numpy as np
import skfuzzy as fuzz
from skfuzzy import control as ctrl

# Fuzzy variables
rtt = ctrl.Antecedent(np.arange(0, 300, 1), 'rtt')
throughput = ctrl.Antecedent(np.arange(0, 100, 1), 'throughput')
loss_rate = ctrl.Antecedent(np.arange(0, 0.1, 0.001), 'loss_rate')

# Output: learning rate adjustment
learning_rate_adj = ctrl.Consequent(np.arange(0.5, 2.0, 0.1), 'learning_rate_adj')

# Membership functions
rtt['low'] = fuzz.trimf(rtt.universe, [0, 0, 50])
rtt['medium'] = fuzz.trimf(rtt.universe, [0, 100, 200])
rtt['high'] = fuzz.trimf(rtt.universe, [150, 300, 300])

throughput['low'] = fuzz.trimf(throughput.universe, [0, 0, 30])
throughput['medium'] = fuzz.trimf(throughput.universe, [10, 50, 90])
throughput['high'] = fuzz.trimf(throughput.universe, [70, 100, 100])

loss_rate['good'] = fuzz.trimf(loss_rate.universe, [0, 0, 0.01])
loss_rate['acceptable'] = fuzz.trimf(loss_rate.universe, [0, 0.02, 0.05])
loss_rate['poor'] = fuzz.trimf(loss_rate.universe, [0.03, 0.1, 0.1])

# Output membership functions
learning_rate_adj['decrease'] = fuzz.trimf(learning_rate_adj.universe, [0.5, 0.5, 0.8])
learning_rate_adj['maintain'] = fuzz.trimf(learning_rate_adj.universe, [0.7, 1.0, 1.3])
learning_rate_adj['increase'] = fuzz.trimf(learning_rate_adj.universe, [1.2, 2.0, 2.0])

# Fuzzy rules
rules = [
    ctrl.Rule(rtt['low'] & throughput['high'] & loss_rate['good'], learning_rate_adj['increase']),
    ctrl.Rule(rtt['high'] | loss_rate['poor'], learning_rate_adj['decrease']),
    ctrl.Rule(throughput['medium'], learning_rate_adj['maintain']),
]

# Control system
learning_rate_ctrl = ctrl.ControlSystem(rules)
learning_rate_simulation = ctrl.ControlSystemSimulation(learning_rate_ctrl)

# Usage
learning_rate_simulation.input['rtt'] = 120
learning_rate_simulation.input['throughput'] = 45
learning_rate_simulation.input['loss_rate'] = 0.03
learning_rate_simulation.compute()

learning_rate_multiplier = learning_rate_simulation.output['learning_rate_adj']
adjusted_learning_rate = base_learning_rate * learning_rate_multiplier
```

**Use Cases**:
- Adaptive hyperparameter tuning (FQ-SAT)
- Action space discretization for DQN/PPO
- Reward function shaping
- Loss classification (CC-OLIA)

### 2.3 LSTM Networks for Time Series Prediction

**Architecture**:
```python
import torch
import torch.nn as nn

class LSTMPredictor(nn.Module):
    def __init__(self, input_dim, hidden_dim=128, num_layers=2, output_dim=1, dropout=0.2):
        super(LSTMPredictor, self).__init__()

        self.hidden_dim = hidden_dim
        self.num_layers = num_layers

        # LSTM layers
        self.lstm = nn.LSTM(
            input_size=input_dim,
            hidden_size=hidden_dim,
            num_layers=num_layers,
            dropout=dropout if num_layers > 1 else 0,
            batch_first=True
        )

        # Fully connected output layer
        self.fc = nn.Linear(hidden_dim, output_dim)

        # Activation
        self.activation = nn.Sigmoid()  # For loss rate prediction
        # Use nn.ReLU() or nn.Linear() for RTT/bandwidth prediction

    def forward(self, x):
        # x shape: (batch_size, sequence_length, input_dim)
        lstm_out, (h_n, c_n) = self.lstm(x)

        # Use last hidden state
        last_hidden = lstm_out[:, -1, :]

        # Output prediction
        prediction = self.fc(last_hidden)

        if self.activation is not None:
            prediction = self.activation(prediction)

        return prediction
```

**Training Setup**:
```python
# Hyperparameters
input_dim = 5  # RTT, throughput, loss_rate, cwnd, queue_length
hidden_dim = 128
num_layers = 2
output_dim = 1  # Predict single value
sequence_length = 20  # Use last 20 timesteps (e.g., 20 seconds)
learning_rate = 1e-3
batch_size = 64
num_epochs = 100

# Loss functions
mse_loss = nn.MSELoss()  # For RTT/bandwidth prediction
bce_loss = nn.BCELoss()  # For loss prediction (binary classification)

# Optimizer
optimizer = torch.optim.Adam(model.parameters(), lr=learning_rate)

# Training loop
for epoch in range(num_epochs):
    for batch_x, batch_y in train_loader:
        # Forward pass
        predictions = model(batch_x)

        # Compute loss
        loss = mse_loss(predictions, batch_y)

        # Backward pass
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
```

**Input Features** (time series):
```python
def prepare_lstm_data(historical_metrics, sequence_length=20):
    """
    Prepare input data for LSTM predictor

    Args:
        historical_metrics: List of dictionaries with keys
            ['rtt', 'throughput', 'loss_rate', 'cwnd', 'queue_length']
        sequence_length: Number of timesteps to use

    Returns:
        X: numpy array of shape (num_samples, sequence_length, input_dim)
        y: numpy array of shape (num_samples, output_dim)
    """
    # Normalize features (0-1 scaling or z-score)
    scaler = StandardScaler()
    normalized_data = scaler.fit_transform(historical_metrics)

    # Create sequences
    X, y = [], []
    for i in range(len(normalized_data) - sequence_length):
        X.append(normalized_data[i:i+sequence_length])
        y.append(normalized_data[i+sequence_length, target_column])

    return np.array(X), np.array(y)
```

**Prediction Output**:
```python
# Predict RTT and loss rate 5-10 seconds ahead
model_rtt = LSTMPredictor(input_dim=5, output_dim=1, activation=None)
model_loss = LSTMPredictor(input_dim=5, output_dim=1, activation=nn.Sigmoid())

# Historical data (last 20 seconds)
historical_data = collect_last_n_seconds(metrics, n=20)

# Predict 5 seconds ahead
input_tensor = torch.tensor(historical_data).unsqueeze(0)
predicted_rtt = model_rtt(input_tensor).item()
predicted_loss = model_loss(input_tensor).item()

# Denormalize
predicted_rtt = scaler_rtt.inverse_transform([[predicted_rtt]])[0][0]
predicted_loss = scaler_loss.inverse_transform([[predicted_loss]])[0][0]
```

**Hyperparameters** (from literature):
- **Hidden dimension**: 64-256 (128 recommended)
- **Num layers**: 2-3 (2 recommended)
- **Sequence length**: 10-30 timesteps (20 recommended)
- **Dropout**: 0.1-0.3 (0.2 recommended)
- **Learning rate**: 1e-3 to 1e-4
- **Batch size**: 32-128

### 2.4 Multi-Armed Bandit (MAB)

#### Upper Confidence Bound (UCB)

**Algorithm**:
```python
import numpy as np
import math

class UCBBandit:
    def __init__(self, num_arms, exploration_constant=np.sqrt(2)):
        """
        Args:
            num_arms: Number of paths
            exploration_constant: Typically sqrt(2)
        """
        self.num_arms = num_arms
        self.c = exploration_constant

        # Statistics
        self.counts = np.zeros(num_arms)  # Number of pulls per arm
        self.rewards = np.zeros(num_arms)  # Total reward per arm
        self.total_pulls = 0

    def select_arm(self):
        """
        Select arm using UCB algorithm
        """
        # First, ensure each arm is tried at least once
        for arm in range(self.num_arms):
            if self.counts[arm] == 0:
                return arm

        # Calculate UCB for each arm
        ucb_values = np.zeros(self.num_arms)
        for arm in range(self.num_arms):
            average_reward = self.rewards[arm] / self.counts[arm]

            # Exploration term
            exploration_bonus = self.c * math.sqrt(
                math.log(self.total_pulls) / self.counts[arm]
            )

            ucb_values[arm] = average_reward + exploration_bonus

        # Select arm with highest UCB
        return np.argmax(ucb_values)

    def update(self, arm, reward):
        """
        Update statistics after pulling an arm
        """
        self.counts[arm] += 1
        self.rewards[arm] += reward
        self.total_pulls += 1
```

**Reward Function for MP-QUIC**:
```python
def calculate_mab_reward(path_state, action_result):
    """
    Calculate reward for MAB after using a path

    Args:
        path_state: Dictionary with 'rtt', 'throughput', 'loss_rate'
        action_result: Dictionary with transmission outcome

    Returns:
        reward: Scalar reward value
    """
    # Throughput reward
    throughput_reward = path_state['throughput'] / 100  # Normalize to 0-1

    # Latency penalty
    rtt_penalty = -1 * (path_state['rtt'] / 300)  # Normalize to 0-1

    # Loss penalty
    loss_penalty = -10 * path_state['loss_rate']

    # Success bonus
    if action_result['transmission_successful']:
        success_bonus = 1.0
    else:
        success_bonus = -5.0

    # Total reward
    reward = throughput_reward + rtt_penalty + loss_penalty + success_bonus

    return reward
```

#### Thompson Sampling

**Algorithm** (Bernoulli rewards):
```python
class ThompsonSamplingBandit:
    def __init__(self, num_arms, alpha_prior=1, beta_prior=1):
        """
        Beta-Binomial model for Thompson Sampling

        Args:
            num_arms: Number of paths
            alpha_prior: Prior success count (default: 1)
            beta_prior: Prior failure count (default: 1)
        """
        self.num_arms = num_arms

        # Beta distribution parameters for each arm
        self.alphas = np.ones(num_arms) * alpha_prior
        self.betas = np.ones(num_arms) * beta_prior

    def select_arm(self):
        """
        Select arm by sampling from Beta distribution
        """
        # Sample from Beta distribution for each arm
        samples = np.zeros(self.num_arms)
        for arm in range(self.num_arms):
            samples[arm] = np.random.beta(self.alphas[arm], self.betas[arm])

        # Select arm with highest sample
        return np.argmax(samples)

    def update(self, arm, success):
        """
        Update Beta parameters after observing reward

        Args:
            arm: Arm that was pulled
            success: Boolean indicating success (True) or failure (False)
        """
        if success:
            self.alphas[arm] += 1
        else:
            self.betas[arm] += 1
```

**Algorithm** (Gaussian rewards - for continuous rewards like throughput):
```python
class GaussianThompsonSamplingBandit:
    def __init__(self, num_arms, mu_prior=0, sigma_prior=1, nu_prior=1, alpha_prior=1):
        """
        Normal-Gamma model for Thompson Sampling (continuous rewards)

        Args:
            num_arms: Number of paths
            mu_prior: Prior mean
            sigma_prior: Prior scale
            nu_prior: Prior degrees of freedom
            alpha_prior: Prior shape
        """
        self.num_arms = num_arms

        # Normal-Gamma parameters for each arm
        self.mu = np.zeros(num_arms) + mu_prior
        self.nu = np.zeros(num_arms) + nu_prior
        self.alpha = np.zeros(num_arms) + alpha_prior
        self.beta = np.zeros(num_arms) + alpha_prior

        # Statistics
        self.counts = np.zeros(num_arms)
        self.sum_rewards = np.zeros(num_arms)
        self.sum_squared_rewards = np.zeros(num_arms)

    def select_arm(self):
        """
        Select arm by sampling from posterior
        """
        samples = np.zeros(self.num_arms)

        for arm in range(self.num_arms):
            # Sample precision from Gamma
            tau = np.random.gamma(self.alpha[arm], 1.0 / self.beta[arm])

            # Sample mean from Normal
            mu_sample = np.random.normal(self.mu[arm], 1.0 / (self.nu[arm] * tau))

            samples[arm] = mu_sample

        return np.argmax(samples)

    def update(self, arm, reward):
        """
        Update parameters after observing reward
        """
        self.counts[arm] += 1
        self.sum_rewards[arm] += reward
        self.sum_squared_rewards[arm] += reward ** 2

        # Update sufficient statistics
        n = self.counts[arm]
        sum_x = self.sum_rewards[arm]
        sum_x2 = self.sum_squared_rewards[arm]

        # Update parameters (conjugate prior update)
        self.nu[arm] += 1
        self.alpha[arm] += 0.5
        self.beta[arm] += (
            self.nu[arm] * (sum_x2 - sum_x**2 / n) +
            (self.nu[arm] * n * (sum_x / n - self.mu[arm])**2) /
            (self.nu[arm] + n)
        ) / (2 * (self.nu[arm] + n))
        self.mu[arm] = (self.nu[arm] * self.mu[arm] + sum_x) / (self.nu[arm] + n)
```

**MAB vs RL**:
- **MAB**: Faster convergence, simpler, assumes independent arms
- **RL**: More powerful, handles state-dependent rewards, slower convergence

**When to Use MAB**:
- **Fast adaptation**: Cold start, new paths appear
- **Simple decisions**: Pure path selection without complex state
- **Complement to RL**: Use MAB for exploration, RL for exploitation

---

## Part 3: State/Action/Reward Spaces Comprehensive Table

### 3.1 State Space Components

| Category | Component | Type | Range | Normalization | Source Papers |
|----------|-----------|------|-------|---------------|---------------|
| **Network Metrics** | | | | | |
| | RTT (per path) | Continuous | 0-300 ms | Min-max (0-1) | FQ-SAT, CC-OLIA, MPQUIC Evaluation |
| | Throughput (per path) | Continuous | 0-100 Mbps | Min-max (0-1) | FQ-SAT, MPR-QUIC |
| | Packet loss rate | Continuous | 0-0.1 | Min-max (0-1) | CC-OLIA, MPQUIC Evaluation |
| | Congestion window (CWND) | Integer | 1-65535 bytes | Log-scale | CC-OLIA |
| | Slow start threshold | Integer | 1-65535 bytes | Log-scale | CC-OLIA |
| | Queue length | Integer | 0-100 packets | Min-max (0-1) | MPQUIC Evaluation |
| | Queueing delay | Continuous | 0-100 ms | Min-max (0-1) | FQ-SAT |
| | Jitter | Continuous | 0-50 ms | Min-max (0-1) | MPQUIC Evaluation |
| **Path Characteristics** | | | | | |
| | Path availability | Binary | 0/1 | N/A | MPQUIC Evaluation |
| | Path quality score | Continuous | 0-1 | Already normalized | FQ-SAT |
| | Bandwidth-delay product | Continuous | 0-10000 bytes | Log-scale | CC-OLIA |
| | SNR | Continuous | 0-40 dB | Min-max (0-1) | MPQUIC Evaluation (3D mobility) |
| | Signal strength | Continuous | -100 to -30 dBm | Min-max (0-1) | MPQUIC Evaluation |
| **Historical Context** | | | | | |
| | RTT history | Time series | Last N values | Min-max (0-1) | FQ-SAT (fuzzification) |
| | Loss history | Time series | Last N values | Min-max (0-1) | CC-OLIA (PLC) |
| | Throughput history | Time series | Last N values | Min-max (0-1) | FQ-SAT |
| | Exponential moving avg (RTT) | Continuous | 0-300 ms | Min-max (0-1) | FQ-SAT |
| | Variance (RTT) | Continuous | 0-100 ms² | Min-max (0-1) | FQ-SAT |
| **Mobility Metrics** | | | | | |
| | Velocity magnitude | Continuous | 0-30 m/s | Min-max (0-1) | MPQUIC Evaluation (3D) |
| | Velocity direction | Continuous | 0-2π radians | Divide by 2π | MPQUIC Evaluation (3D) |
| | Altitude | Continuous | 0-500 m | Min-max (0-1) | MPQUIC Evaluation (3D) |
| | Mobility pattern | Categorical | {waypoint, group, gauss-markov} | One-hot encoding | MPQUIC Evaluation (3D) |
| **Application Context** | | | | | |
| | Stream priority | Categorical | {high, medium, low} | One-hot encoding | MPR-QUIC, HTTP/3 RL |
| | Buffer occupancy | Continuous | 0-100% | Divide by 100 | MPR-QUIC |
| | Playback deadline | Continuous | 0-10 seconds | Min-max (0-1) | MPR-QUIC |
| | Data size | Continuous | 0-1 GB | Log-scale | FQ-SAT |
| | Traffic class | Categorical | {interactive, streaming, bulk} | One-hot encoding | QoS Router (our proposal) |
| **LSTM Predictions** | | | | | |
| | Predicted RTT (t+5s) | Continuous | 0-300 ms | Min-max (0-1) | Our proposal |
| | Predicted loss (t+5s) | Continuous | 0-0.1 | Min-max (0-1) | Our proposal |
| | Predicted throughput (t+5s) | Continuous | 0-100 Mbps | Min-max (0-1) | Our proposal |
| | Prediction confidence | Continuous | 0-1 | Already normalized | Our proposal |
| **Congestion State** | | | | | |
| | Congestion level | Categorical | {low, medium, high} | One-hot encoding | CC-OLIA, FQ-SAT (fuzzification) |
| | Loss type | Categorical | {congestion, random} | One-hot encoding | CC-OLIA (PLC) |
| | RTT trend | Categorical | {increasing, stable, decreasing} | One-hot encoding | CC-OLIA, FQ-SAT |

**Total State Dimension**: 30-50 features (depending on discretization and encoding)

### 3.2 Action Space Components

| Category | Action | Type | Range/Options | Source Papers |
|----------|--------|------|---------------|---------------|
| **Scheduling** | | | | |
| | Path selection | Discrete | {0, 1, 2, ..., N-1} | FQ-SAT, all MPQUIC papers |
| | Data split ratio | Continuous | 0-1 (per path) | FQ-SAT, MPQUIC Evaluation |
| | Stream-to-path assignment | Discrete | {path_id} | HTTP/3 RL, MPR-QUIC |
| | Redundancy level | Continuous | 0-2 (0-2 copies) | MPR-QUIC |
| **Congestion Control** | | | | |
| | CWND adjustment factor | Continuous | 0.5-1.5 | CC-OLIA |
| | Rate allocation | Continuous | 0-1 Mbps per path | CC-OLIA |
| | Multiplicative decrease factor | Continuous | 0.5-0.9 | CC-OLIA |
| | Additive increase factor | Continuous | 1-10 MSS | CC-OLIA |
| **Prioritization** | | | | |
| | Stream priority weight | Continuous | 0-1 | HTTP/3 RL, MPR-QUIC |
| | Queue insertion position | Discrete | {head, middle, tail} | HTTP/3 RL |
| | Transmission deferral | Binary | {defer, send} | MPR-QUIC |
| | Quality reduction | Binary | {reduce, maintain} | MPR-QUIC |
| **QoS Actions** | | | | |
| | Traffic class selection | Discrete | {interactive, streaming, bulk} | Our proposal |
| | Path filtering | Binary | {filter, keep} per path | Our proposal |
| | Deadline constraint enforcement | Binary | {strict, relaxed} | MPR-QUIC |

**Recommended Action Space for Our Project**:
- **DQN**: Discrete actions (path selection + priority weight)
- **PPO**: Continuous actions (data split ratios across all paths)

### 3.3 Reward Functions

| Objective | Component | Formula | Weight | Source Papers |
|-----------|-----------|---------|--------|---------------|
| **Throughput** | Total throughput | (T_t - T_{t-1}) / T_{t-1} | 0.3-0.5 | FQ-SAT, CC-OLIA |
| | Goodput | (G_t - G_{t-1}) / G_{t-1} | 0.2 | FQ-SAT |
| | Completion rate | (completed_bytes / total_bytes) | 0.1 | FQ-SAT |
| **Latency** | RTT reduction | -(RTT_t - RTT_{t-1}) | 0.2-0.3 | FQ-SAT, MPQUIC Evaluation |
| | Queueing delay | -queueing_delay | 0.1 | CC-OLIA |
| | End-to-end delay | -delay | 0.2 | HTTP/3 RL |
| **Fairness** | Jain's fairness index | (∑ x_i)² / (N * ∑ x_i²) - 0.9 | 0.1-0.2 | CC-OLIA, FQ-SAT |
| | Path utilization balance | -std(utilization) | 0.1 | FQ-SAT |
| **Stability** | RTT variance penalty | -variance(RTT) | 0.1 | CC-OLIA |
| | Throughput variance penalty | -variance(throughput) | 0.1 | FQ-SAT |
| **Penalties** | Packet loss penalty | -10 * loss_rate | 0.5-1.0 | CC-OLIA, FQ-SAT |
| | Deadline miss penalty | -100 * (missed_deadlines / total_packets) | 1.0 | MPR-QUIC |
| | Rebuffering penalty | -10 * rebuffering_time | 1.0 | MPR-QUIC |
| | Path starvation penalty | -5 if utilization < 0.1 | 0.5 | FQ-SAT |

**Composite Reward Function** (recommended):
```python
def calculate_composite_reward(state, action, next_state, traffic_class):
    """
    Multi-objective reward function
    """
    reward = 0.0

    # Throughput component
    throughput_gain = (next_state['total_throughput'] - state['total_throughput'])
    reward += 0.3 * (throughput_gain / state['total_throughput'])

    # Latency component
    rtt_reduction = -(next_state['avg_rtt'] - state['avg_rtt'])
    reward += 0.2 * (rtt_reduction / 100)  # Normalize to ~0-1

    # Fairness component
    fairness = calculate_jains_fairness(next_state['per_path_throughput'])
    reward += 0.15 * (fairness - 0.9)  # Penalty if < 0.9

    # Packet loss penalty
    avg_loss = np.mean(next_state['loss_rates'])
    reward -= 0.5 * avg_loss

    # Stability penalty
    rtt_variance = np.var(next_state['rtt_history'])
    reward -= 0.1 * (rtt_variance / 100)

    # Traffic-specific components
    if traffic_class == 'streaming':
        # Deadline penalty
        if 'deadline_misses' in next_state:
            deadline_miss_rate = next_state['deadline_misses'] / next_state['total_packets']
            reward -= 1.0 * deadline_miss_rate

        # Rebuffering penalty
        if 'rebuffering_time' in next_state:
            reward -= 0.5 * (next_state['rebuffering_time'] / 10)  # Normalize

    elif traffic_class == 'interactive':
        # Higher latency penalty for interactive traffic
        rtt_penalty = -2.0 * (next_state['avg_rtt'] / 100)
        reward += rtt_penalty

    return reward
```

**Reward Shaping Techniques**:
1. **Potential-based reward shaping** (preserves optimal policy):
   ```python
   phi = 0.1 * sum(throughput_i) - 0.1 * avg_rtt
   shaped_reward = reward + gamma * phi(next_state) - phi(current_state)
   ```

2. **Reward normalization**: Scale rewards to [-1, 1] for stable training

3. **Reward clipping**: Clip extreme rewards to prevent instability

---

## Part 4: Research Gaps → Our Solutions

### Gap 1: Reactive vs Predictive Approaches ⭐⭐⭐⭐⭐

**Current State**:
- All existing MP-QUIC schedulers (FQ-SAT, Q-ReLeS, Peekaboo) are **reactive**
- Decisions based on current/past measurements only
- No forecasting of future network conditions

**Problem** (from MPQUIC Evaluation paper):
> "As network dynamicity increases, learning-based schedulers' performance degrades because they cannot anticipate rapid changes"

**Our Solution: LSTM Predictor**

**Implementation**:
```python
# Component 1: LSTM Predictor
class LSTMPredictor:
    def __init__(self):
        self.model_rtt = self._build_model()
        self.model_loss = self._build_model()
        self.model_throughput = self._build_model()

    def predict(self, historical_data, time_horizon=5):
        """
        Forecast network metrics 5-10 seconds ahead

        Returns:
            predictions: Dict with 'rtt', 'loss', 'throughput'
        """
        # Prepare input sequences
        X = self._prepare_sequences(historical_data)

        # Predict future metrics
        pred_rtt = self.model_rtt.predict(X)
        pred_loss = self.model_loss.predict(X)
        pred_throughput = self.model_throughput.predict(X)

        return {
            'rtt': pred_rtt,
            'loss': pred_loss,
            'throughput': pred_throughput,
            'confidence': self._calculate_confidence(X)
        }

    def _calculate_confidence(self, X):
        """
        Calculate prediction confidence (e.g., using ensemble or MC dropout)
        """
        # Option 1: Ensemble variance
        predictions = [self.model_rtt.predict(X) for _ in range(10)]
        confidence = 1.0 / (1.0 + np.var(predictions))

        # Option 2: MC Dropout (at inference time)
        # confidence = self._mc_dropout_uncertainty(X)

        return confidence
```

**Integration with RL Agent**:
```python
# Enhanced state with predictions
state = {
    # Current metrics
    'current_rtt': 120,
    'current_throughput': 50,
    'current_loss': 0.02,

    # LSTM predictions (5 seconds ahead)
    'predicted_rtt_t+5s': 180,  # Anticipating degradation
    'predicted_loss_t+5s': 0.08,
    'predicted_throughput_t+5s': 35,

    # Prediction confidence
    'prediction_confidence': 0.85
}

# RL agent makes proactive decision
action = rl_agent.select_action(state)

# Example proactive actions:
if state['predicted_rtt_t+5s'] > state['current_rtt'] * 1.5:
    # Pre-emptively switch path
    action = {'path_selection': backup_path_id}
```

**Benefits**:
- **Proactive path switching**: Switch BEFORE degradation occurs
- **Anticipatory congestion control**: Reduce CWND before congestion
- **Improved performance in dynamic networks**: Address MPQUIC Evaluation finding

**Evaluation Metrics**:
- **Prediction accuracy**: MAPE < 20% for RTT, < 30% for loss rate
- **Performance improvement**: +15-25% vs reactive schedulers in dynamic conditions
- **Reaction time**: Reduced by 3-5 seconds (anticipation advantage)

---

### Gap 2: Basic Q-Learning vs Modern Deep RL ⭐⭐⭐⭐

**Current State**:
- FQ-SAT uses **Q-learning** (tabular method)
- Limited to discrete state spaces
- Poor generalization to unseen states

**Problem**:
- State space discretization loses information
- Q-table memory constraints
- Cannot handle continuous state variables effectively

**Our Solution: DQN/PPO Agent**

**Implementation**:
```python
# Component 2: RL Agent (DQN/PPO)
class RLAgent:
    def __init__(self, algorithm='PPO'):
        if algorithm == 'DQN':
            self.policy_network = DQN(state_dim=30, action_dim=10)
            self.target_network = DQN(state_dim=30, action_dim=10)
        elif algorithm == 'PPO':
            self.policy_network = PPO(state_dim=30, action_dim=10)

        self.replay_buffer = ReplayBuffer(capacity=100000)

    def select_action(self, state):
        """
        Select action using current policy
        """
        state_tensor = torch.tensor(state, dtype=torch.float32).unsqueeze(0)

        with torch.no_grad():
            if isinstance(self.policy_network, DQN):
                q_values = self.policy_network(state_tensor)
                action = q_values.argmax(dim=1).item()
            else:  # PPO
                action_probs, _ = self.policy_network(state_tensor)
                action = torch.distributions.Categorical(action_probs).sample().item()

        return action

    def train(self, batch_size=64):
        """
        Train policy using experience replay
        """
        if len(self.replay_buffer) < batch_size:
            return

        # Sample batch
        states, actions, rewards, next_states, dones = self.replay_buffer.sample(batch_size)

        # Compute loss
        loss = self.compute_loss(states, actions, rewards, next_states, dones)

        # Optimize
        self.optimizer.zero_grad()
        loss.backward()
        self.optimizer.step()

        # Update target network (for DQN)
        if isinstance(self.policy_network, DQN):
            if self.training_steps % 1000 == 0:
                self.target_network.load_state_dict(self.policy_network.state_dict())
```

**Key Enhancements over Q-Learning**:

1. **Continuous State Representation**:
   ```python
   # No discretization needed
   state = {
       'rtt': 127.3,  # Continuous value
       'throughput': 45.7,
       'loss_rate': 0.023
   }

   # Direct input to neural network
   state_vector = np.array([state['rtt'], state['throughput'], state['loss_rate'], ...])
   q_values = policy_network(state_vector)
   ```

2. **Better Generalization**:
   - Neural network learns smooth function approximation
   - Interpolates between seen states
   - Handles unseen states gracefully

3. **Scalability**:
   - Memory: O(network size) vs O(state_space_size * action_space_size)
   - Can handle 30-50 dimensional state spaces
   - No curse of dimensionality from discretization

**Comparison**:
| Aspect | Q-Learning (FQ-SAT) | DQN/PPO (Our Approach) |
|--------|---------------------|------------------------|
| State space | Discrete (grid) | Continuous |
| Memory usage | O(|S| × |A|) | O(network params) |
| Generalization | Poor | Good |
| Training speed | Fast (per step) | Slower (per step) |
| Final performance | Baseline | +10-20% improvement |

**Expected Performance**:
- **Throughput**: +10-15% vs Q-learning (FQ-SAT baseline)
- **Latency**: +5-10% reduction in tail latency (p95, p99)
- **Convergence**: 2-3x slower per step, but better final policy

---

### Gap 3: Single-Component vs Hybrid Multi-Component ⭐⭐⭐⭐

**Current State**:
- Each paper focuses on **single technique**:
  - FQ-SAT: RL only
  - CC-OLIA: Congestion control only
  - MPR-QUIC: Deadline scheduling only

**Problem**:
- No comprehensive, integrated solution
- Suboptimal overall performance

**Our Solution: 4-Component Architecture**

```python
# Integrated System
class AIMPQUICScheduler:
    def __init__(self):
        # Component 1: LSTM Predictor
        self.lstm_predictor = LSTMPredictor()

        # Component 2: RL Agent
        self.rl_agent = RLAgent(algorithm='PPO')

        # Component 3: MAB Scheduler
        self.mab_scheduler = UCBBandit(num_arms=NUM_PATHS)

        # Component 4: QoS Router
        self.qos_router = QoSRouter()

    def schedule_packet(self, packet, current_state, historical_data):
        """
        Integrated scheduling decision
        """
        # Step 1: Classify traffic (QoS Router)
        traffic_class = self.qos_router.classify(packet)

        # Step 2: Predict future conditions (LSTM)
        predictions = self.lstm_predictor.predict(
            historical_data,
            time_horizon=5
        )

        # Step 3: Select path (RL + MAB)
        if self._should_use_mab(current_state):
            # Cold start or rapid changes: use MAB
            path_id = self.mab_scheduler.select_arm()
        else:
            # Stable conditions: use RL
            enhanced_state = {**current_state, **predictions}
            action = self.rl_agent.select_action(enhanced_state)
            path_id = action['path_selection']

        # Step 4: Application-specific adjustments
        if traffic_class == 'streaming':
            path_id = self._apply_deadline_aware_scheduling(
                packet, path_id, predictions
            )

        return path_id

    def _should_use_mab(self, state):
        """
        Decide when to use MAB vs RL
        """
        # Use MAB for:
        # - Cold start (insufficient data)
        # - High mobility (rapid changes)
        # - New path appearance

        if self.rl_agent.training_steps < 1000:
            return True  # Cold start

        if state['velocity_magnitude'] > 20:  # High mobility
            return True

        if state['new_path_detected']:
            return True

        return False
```

**Component Interaction**:

1. **LSTM → RL**: LSTM predictions enhance RL state space
2. **MAB → RL**: MAB handles cold start, RL handles steady state
3. **QoS → All**: Traffic class influences all components
4. **RL → MAB**: RL provides reward signals for MAB

**Benefits**:
- **Synergy**: Components complement each other
- **Robustness**: Multiple decision mechanisms
- **Adaptability**: Automatic component selection based on conditions

**Expected Performance**:
- **Overall**: +25-35% vs best single-component approach
- **Robustness**: Consistent performance across scenarios
- **Adaptation**: 2-3x faster adaptation to changes

---

### Gap 4: Poor RL Performance in Dynamic Environments ⭐⭐⭐⭐⭐

**Current Finding** (from MPQUIC Evaluation paper):
> "As network conditions worsen, learning-based schedulers' advantages decrease"

**Root Causes**:
1. **Non-stationary environment**: Optimal policy changes over time
2. **Slow adaptation**: RL requires many samples to adapt
3. **Exploration penalty**: High exploration hurts performance

**Our Solutions**:

**Solution 1: LSTM for Proactive Adaptation**
```python
# Anticipate changes before they occur
predicted_rtt = lstm_predictor.predict_rtt(historical_data, time_horizon=5)

if predicted_rtt > current_rtt * 1.5:
    # Pre-emptively adjust policy
    rl_agent.adjust_policy_exploration(exploration_rate=0.3)
    rl_agent.adjust_learning_rate(learning_rate=0.2)
```

**Solution 2: Adaptive Learning Rate**
```python
# Increase learning rate during high mobility
if state['mobility_level'] == 'high':
    rl_agent.learning_rate = 0.2  # Faster adaptation
else:
    rl_agent.learning_rate = 0.05  # Standard learning
```

**Solution 3: MAB for Fast Exploration**
```python
# Use MAB to quickly explore new paths
if state['rapid_change_detected']:
    path_id = mab_scheduler.select_arm()  # Fast exploration
else:
    path_id = rl_agent.select_action(state)  # Exploitation
```

**Solution 4: Fuzzy Hyperparameter Tuning**
```python
# Dynamic adjustment based on network conditions (FQ-SAT approach)
learning_rate_multiplier = fuzzy_controller.adjust_learning_rate(
    rtt=state['rtt'],
    loss_rate=state['loss_rate'],
    mobility=state['mobility_level']
)

rl_agent.learning_rate = base_learning_rate * learning_rate_multiplier
```

**Expected Improvement**:
- **High mobility scenarios**: +20-30% vs RL alone (MPQUIC Evaluation baseline)
- **Rapidly changing conditions**: Maintain >80% of low-mobility performance
- **Adaptation speed**: 2-3x faster than static RL

---

## Part 5: Implementation Recommendations

### Component 1: LSTM Predictor

**References**:
- General LSTM techniques from ML-networking papers
- Time series prediction patterns from SDN routing papers

**Algorithm**: Stacked LSTM with attention mechanism

**Architecture**:
```python
class LSTMPredictor(nn.Module):
    def __init__(self, input_dim=5, hidden_dim=128, num_layers=3, output_dim=3):
        super(LSTMPredictor, self).__init__()

        # LSTM layers
        self.lstm = nn.LSTM(
            input_size=input_dim,
            hidden_size=hidden_dim,
            num_layers=num_layers,
            dropout=0.2,
            batch_first=True
        )

        # Attention mechanism
        self.attention = nn.MultiheadAttention(
            embed_dim=hidden_dim,
            num_heads=4
        )

        # Output layers
        self.fc_rtt = nn.Linear(hidden_dim, 1)
        self.fc_loss = nn.Linear(hidden_dim, 1)
        self.fc_throughput = nn.Linear(hidden_dim, 1)

    def forward(self, x):
        # x shape: (batch, seq_len, input_dim)
        lstm_out, _ = self.lstm(x)

        # Attention
        attended_out, _ = self.attention(lstm_out, lstm_out, lstm_out)

        # Use last timestep
        last_out = attended_out[:, -1, :]

        # Predictions
        rtt = self.fc_rtt(last_out)
        loss = torch.sigmoid(self.fc_loss(last_out))  # 0-1 range
        throughput = torch.relu(self.fc_throughput(last_out))  # >= 0

        return rtt, loss, throughput
```

**Parameters**:
- **Input dimensions**: 5 (RTT, throughput, loss, CWND, queue)
- **Hidden dimension**: 128
- **Num layers**: 3
- **Sequence length**: 20 timesteps (20 seconds)
- **Output dimensions**: 3 (RTT, loss, throughput)
- **Time horizon**: 5 seconds ahead

**Training**:
- **Data collection**: Run baseline scheduler for 24-48 hours
- **Dataset size**: 50,000-100,000 samples
- **Train/val/test split**: 70/15/15
- **Loss function**: MSE for RTT/throughput, BCE for loss
- **Optimizer**: Adam (lr=1e-3)
- **Batch size**: 64
- **Epochs**: 100-200
- **Early stopping**: Patience=10 epochs

**Evaluation**:
- **Metrics**: MAPE, RMSE, R²
- **Target accuracy**:
  - RTT: MAPE < 20%
  - Loss rate: MAPE < 30%
  - Throughput: MAPE < 25%
- **Prediction horizon**: Validate 5s, 10s, 15s horizons

**Integration**:
```python
# Online prediction loop
while True:
    # Collect last 20 seconds of data
    historical_data = collect_metrics(duration=20)

    # Predict future (5 seconds ahead)
    pred_rtt, pred_loss, pred_bw = lstm_predictor.predict(historical_data)

    # Feed to RL agent
    enhanced_state = {
        **current_state,
        'predicted_rtt_t+5s': pred_rtt,
        'predicted_loss_t+5s': pred_loss,
        'predicted_throughput_t+5s': pred_bw
    }

    action = rl_agent.select_action(enhanced_state)
```

---

### Component 2: RL Agent (DQN/PPO)

**References**:
- FQ-SAT: Q-learning baseline (replace with DQN)
- Fine-grained HTTP/3 Prioritization: RL for QUIC
- Graph RL for SDN: Advanced RL techniques

**Algorithm**: PPO (recommended) or DQN

**Architecture (PPO)**:
```python
class PPOAgent(nn.Module):
    def __init__(self, state_dim=35, action_dim=10, hidden_dim=256):
        super(PPOAgent, self).__init__()

        # Shared feature extraction
        self.feature_extractor = nn.Sequential(
            nn.Linear(state_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU()
        )

        # Actor (policy network)
        self.actor = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, action_dim),
            nn.Softmax(dim=-1)
        )

        # Critic (value network)
        self.critic = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, 1)
        )

    def forward(self, state):
        features = self.feature_extractor(state)
        action_probs = self.actor(features)
        state_value = self.critic(features)
        return action_probs, state_value

    def select_action(self, state, deterministic=False):
        action_probs, _ = self.forward(state)

        if deterministic:
            action = action_probs.argmax(dim=-1)
        else:
            dist = torch.distributions.Categorical(action_probs)
            action = dist.sample()

        return action
```

**State Space** (35 dimensions):
```python
state = {
    # Current metrics (15 dims)
    'rtt_path0': float, 'rtt_path1': float,
    'throughput_path0': float, 'throughput_path1': float,
    'loss_rate_path0': float, 'loss_rate_path1': float,
    'cwnd_path0': int, 'cwnd_path1': int,
    'queue_length_path0': int, 'queue_length_path1': int,

    # Historical context (10 dims)
    'rtt_history': [float] * 5,  # Last 5 RTT measurements
    'loss_history': [float] * 5,

    # LSTM predictions (9 dims)
    'predicted_rtt_t+5s_path0': float,
    'predicted_rtt_t+5s_path1': float,
    'predicted_loss_t+5s_path0': float,
    'predicted_loss_t+5s_path1': float,
    'predicted_throughput_t+5s_path0': float,
    'predicted_throughput_t+5s_path1': float,
    'prediction_confidence': float,

    # Application context (1 dim)
    'traffic_class': one_hot(3)  # {interactive, streaming, bulk}
}
```

**Action Space** (10 discrete actions):
```python
actions = [
    0: 'use_path0',
    1: 'use_path1',
    2: 'split_50_50',
    3: 'split_70_30',
    4: 'split_30_70',
    5: 'prioritize_path0',
    6: 'prioritize_path1',
    7: 'redundant_transmission',
    8: 'reduce_quality_path0',
    9: 'reduce_quality_path1'
]
```

**Reward Function**:
```python
def calculate_reward(state, action, next_state, traffic_class):
    # Throughput component
    throughput_delta = (next_state['total_throughput'] - state['total_throughput'])
    reward = 0.3 * (throughput_delta / state['total_throughput'])

    # Latency component
    avg_rtt = (next_state['rtt_path0'] + next_state['rtt_path1']) / 2
    prev_avg_rtt = (state['rtt_path0'] + state['rtt_path1']) / 2
    rtt_delta = avg_rtt - prev_avg_rtt
    reward += 0.2 * (-rtt_delta / 100)

    # Fairness component
    throughput_path0 = next_state['throughput_path0']
    throughput_path1 = next_state['throughput_path1']
    fairness = (throughput_path0 + throughput_path1)**2 / (2 * (throughput_path0**2 + throughput_path1**2))
    reward += 0.15 * (fairness - 0.9)

    # Loss penalty
    avg_loss = (next_state['loss_rate_path0'] + next_state['loss_rate_path1']) / 2
    reward -= 0.5 * avg_loss

    # Traffic-specific components
    if traffic_class == 'streaming' and 'deadline_misses' in next_state:
        reward -= 1.0 * next_state['deadline_misses']

    # Stability penalty
    if 'rtt_variance' in next_state:
        reward -= 0.1 * (next_state['rtt_variance'] / 100)

    return reward
```

**Hyperparameters**:
- **Learning rate**: 3e-4
- **Clip epsilon (ε)**: 0.2
- **GAE lambda (λ)**: 0.95
- **Discount factor (γ)**: 0.99
- **PPO epochs**: 10
- **Batch size**: 2048
- **Entropy coefficient**: 0.01

**Training**:
- **Environment**: ns-3 simulator with MP-QUIC
- **Episodes**: 10,000-50,000
- **Steps per episode**: 100-1000 (variable duration)
- **Total steps**: 1-5 million
- **Training time**: 24-72 hours (depending on hardware)

**Evaluation**:
- **Metrics**:
  - Aggregate throughput
  - Average/p95/p99 latency
  - Jain's fairness index
  - Packet loss rate
  - Deadline miss rate (for streaming)
- **Baselines**: minRTT, BLEST, ECF, FQ-SAT (Q-learning)
- **Target**: +15-25% vs best baseline

---

### Component 3: MAB Scheduler

**References**:
- MAB techniques from general networking papers
- Fast adaptation requirements from dynamic networks

**Algorithm**: UCB (primary), Thompson Sampling (alternative)

**Implementation**:
```python
class MABScheduler:
    def __init__(self, num_arms=2, algorithm='UCB'):
        self.num_arms = num_arms
        self.algorithm = algorithm

        if algorithm == 'UCB':
            self.bandit = UCBBandit(num_arms)
        elif algorithm == 'Thompson':
            self.bandit = ThompsonSamplingBandit(num_arms)

    def select_path(self):
        """Select path using MAB algorithm"""
        return self.bandit.select_arm()

    def update(self, path_id, success, throughput, rtt):
        """Update bandit after transmission"""
        # Calculate reward
        reward = self._calculate_reward(success, throughput, rtt)

        # Update bandit
        if self.algorithm == 'UCB':
            self.bandit.update(path_id, reward)
        elif self.algorithm == 'Thompson':
            self.bandit.update(path_id, success)

    def _calculate_reward(self, success, throughput, rtt):
        """Calculate reward for bandit update"""
        if not success:
            return -5.0

        throughput_reward = throughput / 100  # Normalize
        rtt_penalty = -rtt / 300  # Normalize

        return throughput_reward + rtt_penalty

    def reset(self):
        """Reset statistics (e.g., after major network change)"""
        if self.algorithm == 'UCB':
            self.bandit = UCBBandit(self.num_arms)
        elif self.algorithm == 'Thompson':
            self.bandit = ThompsonSamplingBandit(self.num_arms)
```

**Parameters**:
- **UCB exploration constant (c)**: √2 ≈ 1.41
- **Thompson priors**: Beta(1, 1) (uniform prior)
- **Reward normalization**: Scale to [-5, 5] range

**Usage Scenarios**:
1. **Cold start**: First 1000 steps of training
2. **High mobility**: Velocity > 20 m/s
3. **Rapid changes**: Detected prediction error > 50%
4. **New path**: When path appears/disappears

**Integration with RL**:
```python
def select_path_hybrid(self, state):
    """Decide when to use MAB vs RL"""

    # Use MAB for cold start
    if self.rl_agent.training_steps < 1000:
        return self.mab_scheduler.select_path()

    # Use MAB for high mobility
    if state['velocity_magnitude'] > 20:
        return self.mab_scheduler.select_path()

    # Use RL for stable conditions
    return self.rl_agent.select_action(state)
```

**Evaluation**:
- **Metrics**:
  - Convergence speed (steps to 90% optimal)
  - Regret (cumulative vs optimal)
  - Adaptation speed (steps after change)
- **Target**:
  - Convergence: < 100 steps
  - Regret: < 10% of optimal
  - Adaptation: < 50 steps after change

---

### Component 4: QoS Router

**References**:
- MPR-QUIC: Deadline-aware scheduling
- HTTP/3 RL: Stream prioritization
- Fine-grained prioritization: Application-aware routing

**Algorithm**: Traffic classification + application-specific routing

**Implementation**:
```python
class QoSRouter:
    def __init__(self):
        self.classifier = self._build_classifier()
        self.routing_policies = {
            'interactive': self._interactive_policy,
            'streaming_video': self._streaming_video_policy,
            'streaming_audio': self._streaming_audio_policy,
            'bulk': self._bulk_policy
        }

    def classify(self, packet):
        """
        Classify packet into traffic class

        Features:
        - Packet size
        - Inter-arrival time
        - Port numbers
        - Protocol patterns
        """
        features = self._extract_features(packet)
        traffic_class = self.classifier.predict(features)
        return traffic_class

    def route(self, packet, paths_state):
        """
        Apply application-specific routing policy
        """
        traffic_class = self.classify(packet)
        policy = self.routing_policies[traffic_class]
        return policy(packet, paths_state)

    def _interactive_policy(self, packet, paths_state):
        """Minimize latency for interactive traffic"""
        # Select path with lowest RTT
        best_path = min(paths_state, key=lambda p: p['rtt'])
        return best_path['id']

    def _streaming_video_policy(self, packet, paths_state):
        """Deadline-aware routing for video streaming"""
        deadline = packet['playback_deadline']
        time_to_deadline = deadline - time.time()

        # Filter paths that can meet deadline
        viable_paths = [
            p for p in paths_state
            if p['rtt'] / 2 < time_to_deadline
        ]

        if not viable_paths:
            # Use lowest RTT path anyway
            return min(paths_state, key=lambda p: p['rtt'])['id']

        # Select based on priority
        if packet['frame_type'] == 'I_frame':
            # Critical: use lowest latency
            return min(viable_paths, key=lambda p: p['rtt'])['id']
        else:
            # Less critical: balance load
            return min(viable_paths, key=lambda p: p['utilization'])['id']

    def _bulk_policy(self, packet, paths_state):
        """Maximize throughput for bulk transfer"""
        # Select path with highest throughput
        best_path = max(paths_state, key=lambda p: p['throughput'])
        return best_path['id']

    def _build_classifier(self):
        """
        Build traffic classifier

        Options:
        - Rule-based (simple, fast)
        - ML-based (SVM, Random Forest, Neural Network)
        """
        # Option 1: Rule-based
        # (Implement simple rules based on ports, packet sizes, etc.)

        # Option 2: ML-based
        from sklearn.ensemble import RandomForestClassifier

        # Features: [packet_size, inter_arrival_time, src_port, dst_port, protocol]
        # Labels: {interactive, streaming, bulk}

        classifier = RandomForestClassifier(
            n_estimators=100,
            max_depth=10,
            random_state=42
        )

        # Train on labeled traffic data
        # X_train, y_train = collect_traffic_data()
        # classifier.fit(X_train, y_train)

        return classifier
```

**Traffic Classes**:

| Class | Examples | Requirements | Policy |
|-------|----------|--------------|--------|
| **Interactive** | Web browsing, gaming, VoIP | Low latency (< 100ms) | Minimize RTT |
| **Streaming Video** | Video streaming | High throughput, deadline-aware | Deadline scheduling |
| **Streaming Audio** | Audio streaming | Moderate latency, continuous | Balance latency/throughput |
| **Bulk** | File downloads, updates | High throughput | Maximize throughput |

**Integration**:
```python
# QoS-aware scheduling
def schedule_packet_qos(packet, state, lstm_pred, rl_agent, mab_scheduler):
    # Classify traffic
    traffic_class = qos_router.classify(packet)

    # Select path based on traffic class
    if traffic_class == 'interactive':
        # Override RL/MAB for interactive traffic
        return qos_router.route(packet, state['paths'])

    elif traffic_class == 'streaming':
        # Use RL with deadline-aware reward
        enhanced_state = {**state, **lstm_pred, 'traffic_class': 'streaming'}
        return rl_agent.select_action(enhanced_state)

    elif traffic_class == 'bulk':
        # Use RL with throughput-focused reward
        enhanced_state = {**state, **lstm_pred, 'traffic_class': 'bulk'}
        return rl_agent.select_action(enhanced_state)
```

**Evaluation**:
- **Metrics**:
  - Classification accuracy: > 90%
  - Interactive latency: < 100ms (p95)
  - Streaming rebuffering: < 1%
  - Bulk throughput: Maximize
- **Target**:
  - Improve QoS for mixed traffic
  - Fairness across traffic classes

---

## Conclusion & Next Steps

### Summary of Recommendations

**Component 1: LSTM Predictor**
- **Architecture**: 3-layer stacked LSTM with attention
- **Training**: 24-48 hours baseline data collection
- **Target accuracy**: MAPE < 20% (RTT), < 30% (loss)
- **Integration**: Feed predictions to RL agent

**Component 2: RL Agent (PPO)**
- **Architecture**: Actor-critic with shared feature extractor
- **State space**: 35 dimensions (current + historical + predictions)
- **Action space**: 10 discrete actions
- **Training**: 1-5 million steps in ns-3 simulator
- **Target**: +15-25% vs Q-learning (FQ-SAT)

**Component 3: MAB Scheduler**
- **Algorithm**: UCB (primary), Thompson Sampling (alternative)
- **Usage**: Cold start, high mobility, rapid changes
- **Target**: Convergence < 100 steps

**Component 4: QoS Router**
- **Classification**: Rule-based or ML-based
- **Policies**: 4 traffic classes (interactive, streaming, bulk)
- **Target**: Classification accuracy > 90%

### Implementation Roadmap

**Phase 1: Baselines (Weeks 1-4)**
- Implement baseline schedulers (minRTT, BLEST, ECF)
- Set up evaluation framework
- Collect training data

**Phase 2: LSTM Predictor (Weeks 5-8)**
- Train LSTM models
- Validate prediction accuracy
- Integrate with scheduler

**Phase 3: RL Agent (Weeks 9-16)**
- Implement DQN and PPO
- Train in simulator
- Compare with baselines

**Phase 4: MAB + QoS (Weeks 17-20)**
- Implement MAB scheduler
- Implement QoS router
- Integrate all components

**Phase 5: Evaluation (Weeks 21-24)**
- Comprehensive evaluation
- 3D mobility scenarios
- Performance analysis

### Key Papers to Reference

**Critical (5 papers)**:
1. FQ-SAT: Fuzzy Q-learning MPQUIC scheduler
2. CC-OLIA: Dynamic congestion control for MPQUIC
3. Evaluating MPQUIC schedulers: Dynamic wireless networks
4. MPR-QUIC: Partially reliable transmission
5. Fine-grained HTTP/3 prioritization via RL

**Supporting (10 papers)**:
- Graph RL for SDN routing
- DRL-based adaptive routing
- ML-based distributed congestion control
- QUIC performance evaluations
- 3D mobility models

### Expected Contributions

**Novelty**:
1. **Predictive MP-QUIC**: First to use LSTM for proactive scheduling
2. **Hybrid architecture**: 4-component integrated system
3. **Improved dynamic performance**: Address MPQUIC Evaluation finding

**Performance**:
- Overall: +25-35% vs best single-component approach
- Dynamic conditions: +20-30% vs reactive schedulers
- Adaptation: 2-3x faster than static RL

**Publications**:
- Target venues: IEEE INFOCOM, ACM SIGCOMM, IEEE TON
- Conference papers: System description + evaluation
- Journal papers: Extended version with full analysis

---

**Document prepared**: 2026-01-17
**Based on**: 93 research papers comprehensive analysis
**Status**: Ready for implementation
