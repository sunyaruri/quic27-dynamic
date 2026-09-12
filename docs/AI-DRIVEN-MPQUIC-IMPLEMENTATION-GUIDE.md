# AI-Driven MP-QUIC Implementation Guide
## Comprehensive Analysis of 93 Research Papers

**Generated:** 2026-01-17
**Project:** AI-Driven MP-QUIC Connection Management
**Total Papers Analyzed:** 93

---

## Executive Summary

This document provides actionable implementation guidance for building an AI-driven Multi-Path QUIC (MP-QUIC) connection management system based on comprehensive analysis of 93 research papers. The proposed architecture addresses critical research gaps through a four-component hybrid approach:

1. **LSTM Predictor** - Forecast RTT and packet loss 5-10 seconds ahead
2. **RL Agent (DQN/PPO)** - Optimize path scheduling decisions using deep reinforcement learning
3. **MAB Scheduler** - Fast adaptation using Multi-Armed Bandit (UCB/Thompson Sampling)
4. **QoS Router** - Application-aware routing for video, bulk, and interactive traffic

**Key Innovation:** Transform reactive scheduling into proactive, predictive optimization that maintains performance even in highly dynamic environments.

---

## Table of Contents

1. [Critical Papers Analysis](#1-critical-papers-analysis)
2. [Machine Learning Techniques](#2-machine-learning-techniques)
3. [State/Action/Reward Spaces](#3-stateactionreward-spaces)
4. [Research Gaps & Solutions](#4-research-gaps--solutions)
5. [Implementation Recommendations](#5-implementation-recommendations)
6. [Implementation Roadmap](#6-implementation-roadmap)

---

## 1. Critical Papers Analysis

### 1.1 FQ-SAT: Fuzzy Q-Learning-Based MPQUIC Scheduler

**File:** `/home/ross/hafid/quic27/paper/organized/mp-quic/FQ-SAT__A_fuzzy_Q-learning_based_MPQUIC_scheduler_for_....pdf`

**Publication:** Computer Communications 226-227 (2024)
**DOI:** 10.1016/j.comcom.2024.107924

#### State Space Design
- **RTT per path**: Current smoothed RTT measurements
- **Loss rate**: Packet loss percentage per path
- **Bandwidth**: Estimated throughput per path
- **Buffer occupancy**: Send/receive buffer states

#### Action Space
- **Path selection**: Discrete action {0, 1} for each available path
- **Decision granularity**: Per-packet or per-chunk scheduling

#### Fuzzy Logic Implementation
- **Adaptive learning rate (α)**: Dynamically adjusted based on network volatility
- **Exploration rate (ε)**: Fuzzy-tuned based on performance stability
- **Membership functions**:
  - RTT: {Low, Medium, High}
  - Loss: {Low, Medium, High}
  - Bandwidth: {Poor, Fair, Excellent}

#### Performance Results
- **Single-file download**: 3.2%-13.5% reduction (simulation), 4.1%-13.8% (real testbed)
- **Web browsing**: Up to 20.4% reduction in total download time
- **Video streaming**: Up to 97.5% on-time segment delivery

#### Implementation Notes
- Built on **quic-go library** (aligns with this project)
- Uses **Mininet emulator** for testing
- Baselines compared: minRTT, BLEST, ECF, Peekaboo, QSAT

---

### 1.2 CC-OLIA: Dynamic Congestion Control for MPQUIC

**File:** `/home/ross/hafid/quic27/paper/organized/mp-quic/A_dynamic_congestion_control_algorithm_for_multipath_QUIC_....pdf`

**Publication:** Digital Communications and Networks 11 (2025)
**DOI:** 10.1016/j.dcan.2024.11.017

#### Packet Loss Classification (PLC) Mechanism

**Two Loss Types:**

1. **CPL (Congestion Packet Loss)**:
   - Detected by: Queuing delay trends, ACK patterns
   - Response: Multiplicative CWND decrease (β × CWND)
   - Typical β = 0.7-0.8

2. **RPL (Random Packet Loss)**:
   - Detected by: Stable delay, isolated loss events
   - Response: Minimal or no CWND reduction
   - Prevents unnecessary throughput degradation

**Classification Algorithm:**
```
If (RTT_increase > threshold AND loss_rate > threshold):
    Loss_Type = CPL
Else:
    Loss_Type = RPL
```

#### Coupled Slow-Start (CSS)
- **Shared ssthresh**: Paths coordinate slow-start threshold
- **Prevents buffer overflow**: Limits simultaneous exponential growth
- **Coupling factor**: γ (typically 0.5-0.7)

**Algorithm:**
```
For each path i:
    if (CWND_i < ssthresh_shared):
        CWND_i += min(α, (ssthresh_shared - CWND_i) × γ)
```

#### Integration with LSTM Predictor
- **PLC enhances LSTM training**: Provides labeled loss data (congestion vs random)
- **CSS informs prediction**: Coordinated growth patterns improve forecast accuracy
- **Feedback loop**: LSTM predictions guide PLC classification

#### Performance Results
- **Shared bottleneck**: 34.7% throughput improvement vs OLIA
- **Non-shared bottleneck**: 45.7% throughput improvement vs OLIA
- **Fairness**: Maintains Jain's Index > 0.9

---

### 1.3 Evaluating MPQUIC Schedulers in Dynamic Wireless Networks

**File:** `/home/ross/hafid/quic27/paper/organized/mp-quic/Evaluating_MPQUIC_schedulers_in_dynamic_wireless_....pdf`

**Publication:** Computer Networks 272 (2025)
**DOI:** 10.1016/j.comnet.2025.111689

#### 3D Mobility Models

**1. Random Waypoint 3D**
- **Space**: 100m × 100m × 100m
- **Velocity**: 2-4 m/s
- **Parameters**:
  - Pause time: 0-5 seconds
  - Waypoint selection: Uniform random in 3D space
- **Use case**: Independent UAV movement

**2. Reference Point Group Mobility 3D (RPGM)**
- **Group movement**: Logical center moves with Random Waypoint
- **Member deviation**: Random offset from group center
- **Parameters**:
  - Group radius: 10-50m
  - Deviation range: 5-20m
- **Use case**: UAV swarms, coordinated aerial vehicles

**3. Gauss-Markov 3D**
- **Correlated movement**: Smooth trajectory transitions
- **Parameters**:
  - α (tuning parameter): 0.5-0.9 (higher = smoother)
  - Mean velocity and direction
- **Use case**: Realistic drone flight patterns

#### Critical Finding: Why Learning Schedulers Fail

**Problem Identified:**
> "As conditions worsen, [learning-based schedulers'] advantages decrease"

**Root Causes:**
1. **Reactive adaptation**: Q-learning only updates after experiencing poor performance
2. **State space lag**: Current state doesn't reflect imminent changes
3. **Exploration penalty**: In dynamic conditions, exploration causes failures
4. **Training mismatch**: Models trained on static data don't generalize

**Performance Degradation:**
- **Stable conditions**: Q-ReLeS outperforms minRTT by 15-20%
- **High dynamicity**: Advantage drops to <5%
- **High path loss (PLE > 4)**: Learning schedulers become worse than baselines

**Our LSTM Solution:**
- **Predictive state**: Include forecasted RTT/loss in state space
- **Proactive switching**: Change paths BEFORE degradation occurs
- **Anticipatory exploration**: Explore when forecasted to be safe

---

### 1.4 MPR-QUIC: Partially Reliable Transmission

**File:** `/home/ross/hafid/quic27/paper/organized/mp-quic/MPR-QUIC__Multi_path_partially_reliable_transmission_for_....pdf`

**Publication:** Journal of Systems Architecture 153 (2024)
**DOI:** 10.1016/j.sysarc.2024.103195

#### Deadline-Aware Scheduling

**Priority-Based Scheduler:**
```
For each video frame:
    if (frame.priority == HIGH):
        select_path_with(min(RTT, sufficient_bandwidth))
    else:
        select_path_with(max(bandwidth))
```

**Deadline-Based Scheduler:**
```
For each frame with deadline D:
    time_to_deadline = D - current_time
    required_bandwidth = frame_size / time_to_deadline
    select_path_where(bandwidth >= required_bandwidth AND RTT < time_to_deadline)
```

#### Water-Filling Algorithm
```
1. Sort paths by quality metric (RTT × loss / bandwidth)
2. Allocate data to best path until:
   - Path capacity reached OR
   - Diminishing returns threshold
3. Move to next best path
4. Repeat until all data allocated
```

#### Performance Results
- **Rebuffering time**: 70.3% reduction
- **Deadline miss rate**: 60-80% decrease
- **Throughput**: Almost 100% increase for video streaming

#### Integration with QoS Router
- **Application classification**: Video vs bulk vs interactive
- **Priority mapping**: High priority → deadline-aware scheduling
- **Partial reliability**: Skip retransmissions for expired deadlines

---

## 2. Machine Learning Techniques

### 2.1 Reinforcement Learning Algorithms

#### Q-Learning (FQ-SAT, Q-ReLeS)
- **Type**: Value-based, tabular
- **Update rule**: `Q(s,a) ← Q(s,a) + α[r + γ max Q(s',a') - Q(s,a)]`
- **Pros**: Simple, interpretable, converges in small state spaces
- **Cons**: Doesn't scale to large/continuous state spaces
- **Paper usage**: FQ-SAT, Q-ReLeS, Peekaboo

#### Deep Q-Network (DQN) ⭐ RECOMMENDED
- **Type**: Value-based with neural network approximation
- **Architecture**:
  - Input layer: State vector (RTT, loss, bandwidth, etc.)
  - Hidden layers: 2-3 fully connected (64-256 neurons each)
  - Output layer: Q-values for each action
- **Key features**:
  - Experience replay buffer (size: 10,000-100,000 transitions)
  - Target network (update every 1000 steps)
  - ε-greedy exploration (ε: 1.0 → 0.01 over 10,000 steps)

**Recommended for:** RL agent component (starting point)

#### Proximal Policy Optimization (PPO)
- **Type**: Policy gradient, actor-critic
- **Advantages**:
  - Stable training (clipped objective)
  - Handles continuous action spaces
  - Sample efficient
- **Architecture**:
  - Actor network: Policy π(a|s)
  - Critic network: Value V(s)
  - Shared hidden layers (128-256 neurons)
- **Hyperparameters**:
  - Clip range (ε): 0.2
  - Learning rate: 3e-4 to 1e-3
  - GAE λ: 0.95
  - PPO epochs: 3-10

**Recommended for:** Advanced policy optimization (after DQN baseline)

#### Graph Reinforcement Learning
- **Components**: GNN + RL
- **GNN Architecture**:
  - Graph representation: Network topology
  - Node features: Path metrics, congestion states
  - Edge features: Link capacities, delays
  - Aggregation: GCN, GAT, or GraphSAGE
- **Paper usage**: SDN routing optimization
- **Potential use**: Multi-path topology awareness

---

### 2.2 Fuzzy Logic Implementations

#### FQ-SAT Fuzzy System
- **Inputs** (fuzzified):
  - RTT: {Low, Medium, High}
  - Loss rate: {Low, Medium, High}
  - Bandwidth: {Poor, Fair, Excellent}

- **Outputs** (defuzzified):
  - Learning rate α: [0.01, 0.1]
  - Exploration ε: [0.05, 0.3]

- **Membership functions**: Triangular or trapezoidal
- **Inference**: Mamdani-style
- **Rule example**:
  ```
  IF RTT is High AND Loss is High THEN α is High (0.1)
  IF RTT is Low AND Loss is Low THEN α is Low (0.01)
  ```

**Recommendation:** Integrate fuzzy logic for hyperparameter tuning in RL agent

---

### 2.3 LSTM/Time Series Prediction ⭐ KEY COMPONENT

#### LSTM Architecture for RTT Prediction
```python
Input: [RTT_t-60, RTT_t-59, ..., RTT_t-1]  # 60 historical samples
      [Loss_t-60, ..., Loss_t-1]
      [Bandwidth_t-60, ..., Bandwidth_t-1]

LSTM Layers:
  - LSTM(128) → return_sequences=True
  - LSTM(64) → return_sequences=False
  - Dropout(0.2)

Dense Layers:
  - Dense(32, activation='relu')
  - Dense(16, activation='relu')

Output:
  - [RTT_t+1, ..., RTT_t+10]  # 10-step forecast
  - [Loss_t+1, ..., Loss_t+10]
```

#### Training Parameters
- **Sequence length**: 50-100 time steps (5-10 seconds at 10Hz)
- **Forecast horizon**: 10-20 steps (1-2 seconds ahead for fast response)
- **Loss function**: MSE for RTT, Binary cross-entropy for loss
- **Optimizer**: Adam (lr=1e-3 to 1e-4)
- **Batch size**: 32-64
- **Epochs**: 100-300 with early stopping

#### Data Collection
- Sample at 10Hz (every 100ms)
- Collect 24-48 hours for initial training
- Features: RTT, RTT variance, loss rate, throughput, CWND, queue delay

---

### 2.4 Multi-Armed Bandit Methods ⭐ KEY COMPONENT

#### Upper Confidence Bound (UCB) ⭐ RECOMMENDED
```
For each path i:
  Q_i = average_reward[i]
  N_i = selection_count[i]

  UCB_i = Q_i + c × sqrt(ln(total_pulls) / N_i)

Select path with max UCB_i
```

**Parameters:**
- **c (exploration constant)**: 1.0-2.0 (recommended: 1.5)
- **Decay**: Can use c_t = c / sqrt(t)

**Pros:** Optimistic in face of uncertainty, no exploration schedule needed
**Cons:** Requires tracking counts for all arms

#### Thompson Sampling
```
For each path i (Bernoulli reward):
  Sample θ_i ~ Beta(α_i, β_i)
  Select path with max θ_i

  Update:
    α_i += reward
    β_i += (1 - reward)
```

**Parameters:**
- **Prior**: Beta(1, 1) (uniform) or informed prior
- **Non-Bernoulli**: Use Gaussian approximation

**Pros:** Bayesian, automatically balances exploration/exploitation
**Cons:** Requires conjugate prior for efficient updates

**Recommendation:** Use UCB for MAB scheduler component (simpler, well-understood)

---

## 3. State/Action/Reward Spaces

### 3.1 State Space Components

| Category | Metric | Format | Normalization |
|----------|--------|--------|---------------|
| **Current Network State** | | | |
| | RTT per path | Continuous (ms) | /500 (max expected RTT) |
| | RTT variance | Continuous | /100 |
| | Packet loss rate | Continuous [0,1] | Already normalized |
| | Throughput | Continuous (Mbps) | /100 (max expected) |
| | CWND size | Continuous (packets) | /65535 |
| | Queue delay | Continuous (ms) | /200 |
| **Historical Context** | | | |
| | RTT trend (last 10 samples) | Time series | Differenced |
| | Loss rate trend | Time series | Differenced |
| | Throughput trend | Time series | Differenced |
| **Predicted State** (from LSTM) | | | |
| | Forecasted RTT (t+1 to t+10) | Continuous | Same as current |
| | Forecasted loss probability | Continuous [0,1] | Already normalized |
| | Confidence interval | Continuous | /1 |
| **Path Characteristics** | | | |
| | Path availability | Binary {0,1} | Already normalized |
| | Path quality score | Continuous [0,1] | Already normalized |
| | Time since last used | Continuous (s) | /60 |
| **Application Context** | | | |
| | Stream priority | Categorical | One-hot encoded |
| | Buffer occupancy | Continuous [0,1] | Already normalized |
| | Deadline urgency | Continuous [0,1] | Already normalized |
| | Application type | Categorical | One-hot encoded |

**Total State Dimensionality:** ~50-100 features (depending on time series length)

---

### 3.2 Action Space Components

| Category | Action Type | Description | Implementation |
|----------|-------------|-------------|----------------|
| **Path Selection** | Discrete | Choose path for next packet | One-hot vector [N_paths] |
| **Rate Allocation** | Continuous | Bandwidth split ratio | Vector summing to 1.0 |
| **Stream Assignment** | Discrete | Map stream to path | One-hot per stream |
| **Congestion Control** | Continuous | CWND adjustment factor | Multiplier [0.5, 1.5] |
| **Priority Tuning** | Continuous | Stream priority weights | Vector [0, 1] |

**Recommended for Project:**
- **Primary action**: Path selection (discrete, N_paths choices)
- **Secondary action**: Rate allocation for continuous optimization

**Action Space Options:**
1. **Discrete**: DQN with softmax output (N_paths actions) ⭐ START HERE
2. **Continuous**: PPO with Gaussian policy (rate allocation vector)
3. **Hybrid**: Separate discrete path selection + continuous rate tuning

---

### 3.3 Reward Functions

#### Multi-Objective Reward
```python
def calculate_reward(state, action, next_state):
    # 1. Throughput component (positive)
    throughput_reward = (current_throughput - baseline_throughput) / baseline_throughput

    # 2. Latency component (negative)
    latency_penalty = -1 * (avg_rtt - min_rtt) / max_rtt

    # 3. Loss penalty (negative)
    loss_penalty = -1 * loss_rate

    # 4. Fairness component (positive)
    fairness_reward = jain_fairness_index(path_throughputs)

    # 5. Stability component (positive)
    stability_reward = -1 * std(rtt_history) / mean(rtt_history)

    # 6. Exploration penalty (optional)
    exploration_penalty = -0.01 if action == random_action else 0

    # Weighted combination
    w_throughput = 0.4
    w_latency = 0.3
    w_loss = 0.15
    w_fairness = 0.10
    w_stability = 0.05

    total_reward = (
        w_throughput * throughput_reward +
        w_latency * latency_penalty +
        w_loss * loss_penalty +
        w_fairness * fairness_reward +
        w_stability * stability_reward +
        exploration_penalty
    )

    return total_reward
```

#### Jain's Fairness Index
```python
def jain_fairness_index(throughputs):
    n = len(throughputs)
    sum_x = sum(throughputs)
    sum_x_squared = sum(x**2 for x in throughputs)
    return (sum_x**2) / (n * sum_x_squared)
```

#### Application-Aware Reward Modification

**For video streaming:**
```python
# Add deadline awareness
if frame_deadline_missed:
    deadline_penalty = -10.0  # Large penalty
elif frame_delivered_on_time:
    deadline_bonus = 1.0
```

**For interactive traffic:**
```python
# Prioritize latency
w_latency = 0.5  # Increased weight
w_throughput = 0.3  # Decreased weight
```

**For bulk transfer:**
```python
# Prioritize throughput
w_throughput = 0.6
w_latency = 0.2
```

---

## 4. Research Gaps & Solutions

### Gap 1: Reactive vs Predictive Approaches ⭐ CRITICAL

**Current State:** All MP-QUIC schedulers (FQ-SAT, Q-ReLeS, Peekaboo) are **reactive**

**Limitation:**
- Can only respond to degradation after it occurs
- High penalty in dynamic environments (from Evaluating MPQUIC paper)
- Exploration causes failures during instability

**Your Solution: LSTM Predictor Component**

**Implementation:**
1. **Forecast horizon**: 5-10 seconds ahead (50-100 time steps at 10Hz)
2. **Input features**: Last 50-100 samples of RTT, loss, throughput per path
3. **Output**: Predicted RTT and loss probability for next 10 steps
4. **Integration**:
   - Augment RL state space with forecasted metrics
   - Enable proactive path switching before degradation
   - Reduce exploration during predicted instability

**Expected Impact:**
- **20-30% improvement** in highly dynamic scenarios
- **Reduced packet loss** through anticipation
- **Smoother transitions** between paths

**Validation:**
- Test under 3D mobility models (especially Gauss-Markov)
- Compare prediction accuracy: MAE < 10ms for RTT, Accuracy > 85% for loss
- Measure improvement in high-dynamicity scenarios

---

### Gap 2: Basic RL vs Advanced Deep RL

**Current State:** FQ-SAT and Q-ReLeS use **tabular Q-learning**

**Limitations:**
- Poor generalization across network conditions
- Cannot handle continuous or large state spaces
- Slow convergence in complex environments
- No transfer learning capability

**Your Solution: DQN/PPO RL Agent**

**Expected Impact:**
- **15-25% better** than Q-learning in dynamic conditions
- **Faster convergence** (2-3x speedup)
- **Better generalization** across scenarios

**Training Strategy:**
1. **Offline training** in ns-3 simulator (100K-1M episodes)
2. **Online fine-tuning** in real network (continuous learning)
3. **Transfer learning**: Pre-train on diverse scenarios, fine-tune on specific deployment

---

### Gap 3: No Hybrid Multi-Component Systems

**Current State:** Single-technique approaches
- FQ-SAT: Q-learning + Fuzzy Logic only
- Q-ReLeS: Q-learning only
- MPR-QUIC: Heuristic scheduling only

**Limitation:** Each technique addresses only one aspect of the problem

**Your Solution: Four-Component Architecture**

**Component Interactions:**

```
┌─────────────────────────────────────────────────────────────┐
│                    Application Layer                        │
│              (Video, Bulk, Interactive)                     │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│  4. QoS Router                                              │
│  - Classifies traffic type                                  │
│  - Maps to priority/requirements                            │
│  - Adjusts reward function weights                          │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│  3. MAB Scheduler (Fast Adaptation)                         │
│  - UCB for initial path selection                           │
│  - Thompson Sampling for exploration                        │
│  - Quick adaptation to sudden changes                       │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│  2. RL Agent (DQN/PPO)                                      │
│  - Receives state from LSTM + MAB                           │
│  - Makes optimized scheduling decisions                     │
│  - Long-term optimization                                   │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│  1. LSTM Predictor                                          │
│  - Forecasts RTT and loss 5-10s ahead                       │
│  - Provides predictive state to RL agent                    │
│  - Enables proactive decisions                              │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│              Network Interface (Multi-path)                 │
│           ISP0 (WiFi) │ ISP1 (Cellular) │ ISP2...           │
└─────────────────────────────────────────────────────────────┘
```

**Workflow:**
1. **LSTM Predictor**: Continuously forecasts network conditions
2. **MAB Scheduler**: Provides fast initial path selection based on bandit feedback
3. **RL Agent**: Optimizes long-term performance using predictions + MAB recommendations
4. **QoS Router**: Adjusts behavior based on application requirements

**Synergy Benefits:**
- **LSTM + RL**: Predictive state enables proactive optimization
- **MAB + RL**: Fast adaptation (MAB) + long-term optimization (RL)
- **QoS + All**: Application-aware resource allocation

---

### Gap 4: Poor Performance in Dynamic Environments

**Finding** (from Evaluating MPQUIC paper):
> "As conditions worsen, [learning-based schedulers'] advantages decrease"

**Root Causes:**
1. **Reactive adaptation**: Too slow to respond to rapid changes
2. **Exploration penalty**: Random exploration fails during instability
3. **State space lag**: Current state doesn't predict future conditions

**Your Solutions:**

**1. LSTM Predictor** (Proactive Adaptation)
- Anticipate degradation before it occurs
- Switch paths pre-emptively
- Reduce exploration during predicted instability

**2. MAB Scheduler** (Fast Adaptation)
- UCB provides optimistic exploration
- Quick convergence to best path in sudden changes
- Handles non-stationary environments better than pure RL

**3. Hybrid Decision Making**
```python
def hybrid_path_selection(state, lstm_forecast, mab_scores, rl_policy):
    # Base selection from RL
    rl_scores = rl_policy(state)

    # Adjust based on LSTM predictions
    for path in paths:
        if lstm_forecast[path].rtt > threshold:
            rl_scores[path] *= 0.5  # Penalize predicted poor paths

    # Incorporate MAB for under-explored paths
    for path in paths:
        if mab_scores[path].uncertainty > threshold:
            rl_scores[path] += mab_bonus  # Boost exploration

    # Select best path
    return argmax(rl_scores)
```

**Expected Impact:**
- **Maintain RL advantage** even in high-dynamicity scenarios
- **10-15% improvement** over Q-ReLeS in dynamic conditions
- **Robust performance** across all mobility models

---

## 5. Implementation Recommendations

### 5.1 Component 1: LSTM Predictor

#### Papers to Reference
- **Evaluating MPQUIC Schedulers**: For dynamic environment challenges
- **CC-OLIA**: For loss classification labels to train LSTM
- **QUIC on the Fast Lane**: For high-speed RTT measurement techniques

#### Architecture Specification

```python
class LSTMPathPredictor(nn.Module):
    def __init__(self, input_dim=3, hidden_dim=128, num_layers=2,
                 output_dim=20, seq_len=60):
        super().__init__()
        self.input_dim = input_dim  # RTT, loss, throughput per path
        self.hidden_dim = hidden_dim
        self.num_layers = num_layers
        self.seq_len = seq_len

        # LSTM layers
        self.lstm = nn.LSTM(
            input_size=input_dim * num_paths,  # All paths
            hidden_size=hidden_dim,
            num_layers=num_layers,
            batch_first=True,
            dropout=0.2
        )

        # Fully connected layers
        self.fc1 = nn.Linear(hidden_dim, 64)
        self.fc2 = nn.Linear(64, 32)

        # Output heads
        self.rtt_head = nn.Linear(32, output_dim)  # 10-step forecast × 2 paths
        self.loss_head = nn.Linear(32, output_dim)  # Loss probability

    def forward(self, x):
        # x shape: (batch, seq_len, input_dim × num_paths)
        lstm_out, _ = self.lstm(x)
        last_hidden = lstm_out[:, -1, :]  # Last time step

        fc_out = F.relu(self.fc1(last_hidden))
        fc_out = F.relu(self.fc2(fc_out))

        rtt_pred = self.rtt_head(fc_out)
        loss_pred = torch.sigmoid(self.loss_head(fc_out))

        return rtt_pred, loss_pred
```

#### Training Procedure

**Data Collection:**
1. Run baseline schedulers (minRTT, BLEST, ECF) for 24-48 hours
2. Log at 10Hz: RTT, RTT variance, loss rate, throughput per path
3. Label data with CC-OLIA's PLC mechanism (congestion vs random loss)

**Training Parameters:**
```python
# Model
input_dim = 3  # RTT, loss, throughput
hidden_dim = 128
num_layers = 2
seq_len = 60  # 6 seconds at 10Hz
output_dim = 20  # 10 steps × 2 paths

# Training
learning_rate = 1e-3
batch_size = 64
epochs = 200
early_stopping_patience = 20

# Loss functions
rtt_loss_fn = nn.MSELoss()
loss_loss_fn = nn.BCELoss()
total_loss = rtt_loss_fn + loss_loss_fn

# Optimizer
optimizer = torch.optim.Adam(model.parameters(), lr=learning_rate)
scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(
    optimizer, mode='min', factor=0.5, patience=10
)
```

**Validation Metrics:**
- **RTT MAE**: < 10ms (acceptable), < 5ms (good)
- **Loss classification accuracy**: > 85%
- **Forecast horizon**: Useful predictions 5-10 seconds ahead

**Deployment:**
- Retrain weekly with new data (online learning)
- Use ensemble of 3 models for robustness
- Fallback to heuristics if prediction confidence < threshold

---

### 5.2 Component 2: RL Agent (DQN)

#### Papers to Reference
- **FQ-SAT**: For state/action space design, reward function
- **Fine-grained HTTP/3 Prioritization via RL**: For stream-level RL
- **Graph RL for SDN Routing**: For advanced architecture ideas

#### State Space Design

```python
def get_state(packet_info, path_metrics, lstm_predictions, app_context):
    """
    Constructs state vector for RL agent

    Returns: numpy array of shape (state_dim,)
    """
    state = []

    # Current network metrics (per path)
    for path in paths:
        state.extend([
            normalize(path.current_rtt, 0, 500),  # RTT
            normalize(path.loss_rate, 0, 1),       # Loss rate
            normalize(path.throughput, 0, 100),   # Throughput
            normalize(path.cwnd, 0, 65535),       # CWND
            path.available                        # Binary availability
        ])

    # LSTM predictions (forecasted metrics)
    for path in paths:
        pred_rtt, pred_loss = lstm_predictions[path]
        state.extend([
            normalize(pred_rtt, 0, 500),
            pred_loss  # Already [0, 1]
        ])

    # Historical trends (last 5 samples)
    for path in paths:
        rtt_trend = path.rtt_history[-5:]
        state.extend(normalize(rtt_trend, 0, 500))

    # Application context
    state.extend([
        app_context.stream_priority,      # 0-1
        app_context.buffer_occupancy,     # 0-1
        app_context.deadline_urgency,     # 0-1
        one_hot_encode(app_context.app_type, 3)  # Video, bulk, interactive
    ])

    return np.array(state)
```

**Total state dimension:** ~50-100 (depending on number of paths)

#### DQN Architecture

```python
class DQNAgent(nn.Module):
    def __init__(self, state_dim, action_dim, hidden_dims=[256, 128]):
        super().__init__()

        # Q-network
        layers = []
        input_dim = state_dim
        for hidden_dim in hidden_dims:
            layers.extend([
                nn.Linear(input_dim, hidden_dim),
                nn.ReLU(),
                nn.Dropout(0.2)
            ])
            input_dim = hidden_dim

        layers.append(nn.Linear(input_dim, action_dim))
        self.q_network = nn.Sequential(*layers)

        # Target network (for stable training)
        self.target_network = nn.Sequential(*layers)
        self.update_target_network()

    def forward(self, state):
        return self.q_network(state)

    def update_target_network(self):
        self.target_network.load_state_dict(self.q_network.state_dict())

    def select_action(self, state, epsilon=0.0):
        if random.random() < epsilon:
            return random.randint(0, self.action_dim - 1)
        with torch.no_grad():
            q_values = self.forward(state)
            return q_values.argmax().item()
```

#### Training Loop

```python
def train_dqn(agent, env, num_episodes=10000):
    replay_buffer = ReplayBuffer(capacity=100000)
    epsilon_start = 1.0
    epsilon_end = 0.01
    epsilon_decay = 10000
    gamma = 0.99
    batch_size = 64
    target_update_freq = 1000

    for episode in range(num_episodes):
        state = env.reset()
        episode_reward = 0

        while not env.done:
            # Epsilon-greedy action selection
            epsilon = max(epsilon_end, epsilon_start - episode / epsilon_decay)
            action = agent.select_action(state, epsilon)

            # Execute action
            next_state, reward, done, info = env.step(action)

            # Store transition
            replay_buffer.add(state, action, reward, next_state, done)

            # Train
            if len(replay_buffer) > batch_size:
                batch = replay_buffer.sample(batch_size)
                loss = compute_dqn_loss(agent, batch, gamma)

                optimizer.zero_grad()
                loss.backward()
                optimizer.step()

            # Update target network
            if episode % target_update_freq == 0:
                agent.update_target_network()

            episode_reward += reward
            state = next_state

        # Logging
        if episode % 100 == 0:
            print(f"Episode {episode}, Reward: {episode_reward:.2f}, Epsilon: {epsilon:.3f}")
```

#### Hyperparameters

| Parameter | Value | Range | Justification |
|-----------|-------|-------|---------------|
| Learning rate | 1e-3 | 1e-4 to 1e-3 | Standard for DQN |
| Gamma (discount) | 0.99 | 0.95-0.99 | High for long-term optimization |
| Epsilon decay | 10000 | 5000-20000 | Sufficient exploration |
| Batch size | 64 | 32-128 | Balance stability/speed |
| Replay buffer | 100000 | 50000-200000 | Store diverse transitions |
| Target update | 1000 steps | 500-2000 | Stable training |

#### Evaluation Metrics

**Target Performance** (compared to baselines):
- **vs minRTT**: +20% throughput, -15% latency
- **vs BLEST**: +15% throughput, -10% latency
- **vs FQ-SAT**: +10% throughput, -5% latency (especially in dynamic conditions)

---

### 5.3 Component 3: MAB Scheduler

#### Papers to Reference
- **FQ-SAT**: For integration with fuzzy logic
- **Scalable Q-Learning for SD-FANETs**: For bandit approaches in networking

#### UCB Implementation

```python
class UCBScheduler:
    def __init__(self, num_paths=2, c=1.5):
        self.num_paths = num_paths
        self.c = c  # Exploration constant

        # Statistics per path
        self.counts = np.zeros(num_paths)  # Selection counts
        self.rewards = np.zeros(num_paths)  # Total rewards
        self.avg_rewards = np.zeros(num_paths)  # Average rewards

    def select_path(self):
        # Initialize: play each arm once
        for path in range(self.num_paths):
            if self.counts[path] == 0:
                return path

        # Compute UCB for each path
        total_count = np.sum(self.counts)
        ucb_values = np.zeros(self.num_paths)

        for path in range(self.num_paths):
            exploration = self.c * np.sqrt(np.log(total_count) / self.counts[path])
            ucb_values[path] = self.avg_rewards[path] + exploration

        # Select path with max UCB
        return np.argmax(ucb_values)

    def update(self, path, reward):
        self.counts[path] += 1
        self.rewards[path] += reward
        self.avg_rewards[path] = self.rewards[path] / self.counts[path]
```

#### Integration with RL Agent

```python
class HybridScheduler:
    def __init__(self, rl_agent, mab_scheduler, alpha=0.7):
        self.rl_agent = rl_agent  # DQN or PPO agent
        self.mab = mab_scheduler  # UCB or Thompson Sampling
        self.alpha = alpha  # Weight for RL vs MAB

        # Adaptation tracking
        self.recent_changes = 0
        self.change_threshold = 5  # Sudden change detection

    def select_path(self, state, lstm_predictions=None):
        # Get RL recommendation
        rl_action = self.rl_agent.select_action(state, epsilon=0.0)

        # Get MAB recommendation
        mab_action = self.mab.select_path()

        # Detect sudden changes (e.g., handover, link failure)
        if self._detect_sudden_change(state):
            # Trust MAB more during sudden changes
            weight_mab = 0.7
            weight_rl = 0.3
        else:
            # Trust RL more during stable periods
            weight_rl = self.alpha
            weight_mab = 1 - self.alpha

        # Combine recommendations
        rl_scores = np.zeros(self.num_paths)
        mab_scores = np.zeros(self.num_paths)

        rl_scores[rl_action] = weight_rl
        mab_scores[mab_action] = weight_mab

        # Add LSTM prediction adjustments
        if lstm_predictions is not None:
            for path in range(self.num_paths):
                pred_rtt, pred_loss = lstm_predictions[path]
                if pred_rtt > threshold:
                    mab_scores[path] *= 0.5

        # Select best combined action
        combined_scores = rl_scores + mab_scores
        return np.argmax(combined_scores)

    def _detect_sudden_change(self, state):
        # Simple change detection: sudden RTT spike or loss increase
        rtts = state[:self.num_paths]  # First num_paths entries are RTT
        recent_rtt_variance = np.var(rtts)

        if recent_rtt_variance > self.change_threshold:
            self.recent_changes += 1
        else:
            self.recent_changes = 0

        return self.recent_changes > 3
```

#### Parameters

| Parameter | Value | Justification |
|-----------|-------|---------------|
| c (UCB constant) | 1.5 | Balances exploration/exploitation |
| alpha (RL weight) | 0.7 | Trust RL more in stable conditions |
| change_threshold | 5 (ms) | Detect significant RTT changes |
| adaptation_window | 3 steps | Confirm persistent change |

---

### 5.4 Component 4: QoS Router

#### Papers to Reference
- **MPR-QUIC**: For deadline-aware scheduling
- **Exploiting Stream Scheduling in QUIC**: For stream prioritization
- **Fine-grained HTTP/3 Prioritization**: For RL-based prioritization

#### Traffic Classification

```python
class TrafficClassifier:
    def __init__(self):
        self.app_types = {
            'video': {'priority_weight': 0.5, 'latency_weight': 0.3, 'throughput_weight': 0.2},
            'bulk': {'priority_weight': 0.1, 'latency_weight': 0.2, 'throughput_weight': 0.7},
            'interactive': {'priority_weight': 0.3, 'latency_weight': 0.6, 'throughput_weight': 0.1}
        }

    def classify(self, stream_info):
        """
        Classify stream based on:
        - Packet size distribution
        - Inter-arrival times
        - Port numbers
        - Protocol hints
        """
        packet_sizes = stream_info['packet_sizes']
        inter_arrival_times = stream_info['inter_arrival_times']

        # Heuristic classification
        avg_packet_size = np.mean(packet_sizes)
        avg_iat = np.mean(inter_arrival_times)

        if avg_packet_size > 1200 and avg_iat < 0.01:
            return 'video'  # Large packets, high frequency
        elif avg_packet_size < 500 and avg_iat < 0.001:
            return 'interactive'  # Small packets, very high frequency
        else:
            return 'bulk'  # Default
```

#### Reward Function Adjustment

```python
class QoSAwareReward:
    def __init__(self, traffic_classifier):
        self.classifier = traffic_classifier

    def compute_reward(self, state, action, next_state, stream_info):
        # Base reward
        base_reward = compute_base_reward(state, action, next_state)

        # Classify traffic
        app_type = self.classifier.classify(stream_info)
        weights = self.classifier.app_types[app_type]

        # Adjust weights based on application
        w_throughput = weights['throughput_weight']
        w_latency = weights['latency_weight']
        w_priority = weights['priority_weight']

        # Recompute reward with app-specific weights
        throughput_reward = (next_state.throughput - state.throughput) / baseline
        latency_reward = -1 * (next_state.rtt - state.rtt) / max_rtt
        priority_reward = 1.0 if next_state.meets_deadline else -1.0

        qos_reward = (
            w_throughput * throughput_reward +
            w_latency * latency_reward +
            w_priority * priority_reward
        )

        return qos_reward
```

#### Deadline-Aware Scheduling

```python
class DeadlineAwareScheduler:
    def __init__(self, base_scheduler):
        self.base_scheduler = base_scheduler  # RL or MAB scheduler

    def select_path(self, stream_info, path_metrics, lstm_predictions):
        deadline = stream_info['deadline']
        time_remaining = deadline - current_time()

        if time_remaining < threshold_urgent:
            # Urgent: Use fastest path (min RTT)
            return np.argmin(path_metrics['rtt'])
        elif time_remaining < threshold_moderate:
            # Moderate: Use LSTM predictions
            best_pred_rtt = float('inf')
            best_path = 0
            for path in range(num_paths):
                pred_rtt = lstm_predictions[path][0]
                if pred_rtt < best_pred_rtt:
                    best_pred_rtt = pred_rtt
                    best_path = path
            return best_path
        else:
            # Not urgent: Use base scheduler
            return self.base_scheduler.select_path(stream_info, path_metrics)
```

---

## 6. Implementation Roadmap

### Phase 1: Literature Review & Baselines (Weeks 1-4)

**Tasks:**
- [ ] Read FQ-SAT paper in detail (extract state/action space)
- [ ] Read CC-OLIA paper (study PLC mechanism)
- [ ] Read MPQUIC Evaluation paper (document 3D mobility)
- [ ] Read MPR-QUIC paper (study deadline scheduling)

**Deliverables:**
- Complete state/action space specification
- Baseline scheduler requirements (minRTT, BLEST, ECF)
- LSTM predictor architecture specification
- RL agent algorithm selection (DQN vs PPO)

---

### Phase 2: Baseline Implementation (Weeks 5-8)

**Tasks:**
- [ ] Implement minRTT scheduler
- [ ] Implement BLEST scheduler (block-based)
- [ ] Implement ECF scheduler (earliest completion first)
- [ ] Set up ns-3/Docker testbed (extend current setup)
- [ ] Implement metrics collection framework

**Validation:**
- Reproduce FQ-SAT baseline results (within 10% margin)
- Test under 2D mobility (before 3D)

---

### Phase 3: Data Collection (Weeks 9-12)

**Tasks:**
- [ ] Deploy baseline schedulers in testbed
- [ ] Collect 24-48 hours of training data
- [ ] Label data with CC-OLIA's PLC mechanism
- [ ] Generate synthetic edge cases
- [ ] Clean and preprocess data

**Data Requirements:**
- 10Hz sampling (every 100ms)
- Features: RTT, loss, throughput, CWND per path
- Labels: Congestion vs random loss (for PLC)

---

### Phase 4: LSTM Predictor (Weeks 13-16)

**Tasks:**
- [ ] Implement LSTM architecture
- [ ] Train on collected data
- [ ] Validate prediction accuracy
- [ ] Integrate into testbed
- [ ] Test proactive path switching

**Success Criteria:**
- RTT MAE < 10ms
- Loss classification accuracy > 85%
- Useful predictions 5-10 seconds ahead

---

### Phase 5: RL Agent (Weeks 17-24)

**Tasks:**
- [ ] Implement DQN agent
- [ ] Define state/action/reward spaces
- [ ] Train in simulation (100K-1M episodes)
- [ ] Validate against baselines
- [ ] Optional: Implement PPO for comparison

**Success Criteria:**
- 15-25% better than Q-learning
- Maintain performance in dynamic conditions
- Converges in <100K episodes

---

### Phase 6: MAB Scheduler (Weeks 25-28)

**Tasks:**
- [ ] Implement UCB scheduler
- [ ] Implement Thompson Sampling (optional)
- [ ] Integrate with RL agent
- [ ] Test adaptation speed
- [ ] Validate hybrid approach

**Success Criteria:**
- Fast adaptation (<100 episodes)
- Improves RL performance in sudden changes
- Minimal overhead (<1% CPU)

---

### Phase 7: QoS Router (Weeks 29-32)

**Tasks:**
- [ ] Implement traffic classifier
- [ ] Implement deadline-aware scheduling
- [ ] Integrate with scheduler
- [ ] Test QoS improvements
- [ ] Validate application-aware routing

**Success Criteria:**
- Classification accuracy > 90%
- 20-30% improvement for deadline-sensitive traffic
- Minimal overhead for bulk traffic

---

### Phase 8: Integration & Evaluation (Weeks 33-36)

**Tasks:**
- [ ] Integrate all four components
- [ ] Comprehensive evaluation
- [ ] Test under 3D mobility models
- [ ] Performance analysis
- [ ] Write paper/report

**Evaluation Scenarios:**
1. **Stable conditions** (low dynamicity)
2. **High dynamicity** (Gauss-Markov 3D)
3. **UAV swarm** (RPGM 3D)
4. **Mixed applications** (video + bulk + interactive)

**Metrics:**
- Throughput (aggregate and per-flow)
- Latency (p50, p95, p99)
- Fairness (Jain's index)
- Stability (variance over time)
- Computational overhead
- Prediction accuracy (for LSTM)

---

## Performance Targets

### Compared to FQ-SAT (Q-learning)

| Scenario | Throughput | Latency | Packet Loss |
|----------|-----------|---------|-------------|
| **Stable conditions** | +10-15% | -15-25% | -10-20% |
| **Dynamic conditions** | +20-30% | -20-30% | -15-25% |

### Compared to Baselines (minRTT, BLEST)

| Scenario | Throughput | Latency | Packet Loss |
|----------|-----------|---------|-------------|
| **Stable conditions** | +30-50% | -20-40% | -15-25% |
| **Dynamic conditions** | +40-60% | -30-50% | -20-30% |

### Fairness & Stability
- **Jain's Fairness Index**: > 0.9 (maintained across all scenarios)
- **RTT Stability**: < 15% coefficient of variation
- **Computational Overhead**: < 5% CPU, < 100MB memory

---

## Critical Success Factors

1. **LSTM prediction accuracy**: Must achieve MAE < 10ms for RTT
2. **State representation quality**: Include both current and predicted metrics
3. **Reward function design**: Balance throughput, latency, fairness
4. **Training data diversity**: Cover various network conditions
5. **Real-time constraints**: Inference < 10ms per decision

---

## Potential Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| LSTM prediction errors | Poor decisions | Ensemble models, confidence thresholds |
| RL training instability | Non-convergence | Use PPO, careful hyperparameter tuning |
| Computational overhead | Deployment infeasible | Optimize models, use hardware acceleration |
| Overfitting to training data | Poor generalization | Diverse training data, regularization |
| Non-stationary environments | Performance degradation | MAB component, online adaptation |

---

## Key References

### Papers to Read First

1. **FQ-SAT**: `FQ-SAT__A_fuzzy_Q-learning_based_MPQUIC_scheduler_for_....pdf`
   - Priority: ⭐⭐⭐⭐⭐
   - Focus: State/action space, fuzzy logic, performance results

2. **CC-OLIA**: `A_dynamic_congestion_control_algorithm_for_multipath_QUIC_....pdf`
   - Priority: ⭐⭐⭐⭐⭐
   - Focus: PLC mechanism, CSS algorithm

3. **Evaluating MPQUIC**: `Evaluating_MPQUIC_schedulers_in_dynamic_wireless_....pdf`
   - Priority: ⭐⭐⭐⭐⭐
   - Focus: 3D mobility, dynamic environment challenges

4. **MPR-QUIC**: `MPR-QUIC__Multi_path_partially_reliable_transmission_for_....pdf`
   - Priority: ⭐⭐⭐⭐
   - Focus: Deadline-aware scheduling, QoS

### Additional ML Papers

5. **Graph RL for SDN Routing**: `Graph_Neural_Networks_for_routing_optimization_in_Software_....pdf`
6. **DRL-based routing**: `DRL-based_routing_algorithm_with_guaranteed_loss,_latency_....pdf`
7. **GROM routing optimization**: `GROM__A_generalized_routing_optimization_method_with_....pdf`

---

## Conclusion

This comprehensive analysis of 93 research papers provides a solid foundation for implementing an AI-driven MP-QUIC connection management system. The four-component architecture (LSTM Predictor + RL Agent + MAB Scheduler + QoS Router) directly addresses critical research gaps identified in the literature:

1. **Transforming reactive scheduling into proactive optimization** through LSTM forecasting
2. **Advancing beyond basic Q-learning** with deep reinforcement learning (DQN/PPO)
3. **Creating a hybrid multi-component system** that leverages complementary techniques
4. **Maintaining performance in dynamic environments** through predictive adaptation

The expected performance improvements (20-30% in dynamic conditions) directly address the key limitation identified in recent research: *"As conditions worsen, [learning-based schedulers'] advantages decrease."*

By following the 36-week implementation roadmap and adhering to the detailed specifications provided in this document, the project can deliver a novel AI-driven MP-QUIC system that advances the state-of-the-art in multipath network scheduling.

---

**Document Status:** ✅ Complete
**Last Updated:** 2026-01-17
**Project:** AI-Driven MP-QUIC Connection Management
**Total Papers Analyzed:** 93
