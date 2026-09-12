# AI-Driven MP-QUIC: Master Implementation Plan

**Project Goal**: Create an intelligent Multipath QUIC implementation that uses AI/ML to optimize traffic distribution across multiple ISP paths in real-time.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [System Architecture](#system-architecture)
3. [AI/ML Components](#aiml-components)
4. [Implementation Roadmap](#implementation-roadmap)
5. [Technical Stack](#technical-stack)
6. [Key Components](#key-components)
7. [Training & Evaluation](#training--evaluation)
8. [Deployment Strategy](#deployment-strategy)
9. [Success Metrics](#success-metrics)
10. [References](#references)

---

## Project Overview

### What is MP-QUIC?

**MP-QUIC** (Multipath QUIC) is an extension of the QUIC protocol that allows simultaneous use of multiple network paths for data transmission. This is particularly valuable for:

- **Multi-homed devices** (phones with WiFi + cellular)
- **Multi-ISP environments** (your simulator setup)
- **Resilient connectivity** (failover, redundancy)
- **Aggregated bandwidth** (combining multiple links)

### Why AI-Driven?

Traditional multipath schedulers use **static heuristics**:
- Round-robin
- Lowest RTT first
- Weighted fair queuing

**AI-driven schedulers** can:
- **Learn** optimal strategies from experience
- **Predict** network condition changes
- **Adapt** to new environments automatically
- **Optimize** for application-specific goals

### Your Use Case

Your multi-ISP simulator is perfect for MP-QUIC:

```
client (193.167.0.100, 193.167.4.100)
    │
    ├─ ISP0 ── sim (193.167.0.2 ↔ 193.167.100.2) ── server
    │                                                     (193.167.100.100)
    │                                                     (193.167.6.100)
    │
    └─ ISP1 ── sim-1 (193.167.4.2 ↔ 193.167.6.2) ───────┘
```

**Goal**: Intelligently decide which ISP to use for each packet/stream based on real-time conditions.

---

## System Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                    AI-MP-QUIC Controller                          │
├──────────────────────────────────────────────────────────────────┤
│                                                                    │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                    Application Layer                        │ │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │ │
│  │  │  Video   │  │  Gaming  │  │  File    │  │  Web     │   │ │
│  │  │ Streaming│  │ /Voice   │  │ Transfer │  │ Browsing │   │ │
│  │  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                              │                                     │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                 QoS-Aware Scheduler                          │ │
│  │  ┌──────────────────────────────────────────────────────┐   │ │
│  │  │  Stream Classification:                              │   │ │
│  │  │  • Interactive (minimize latency)                    │   │ │
│  │  │  • Streaming (stable throughput, low jitter)         │   │ │
│  │  │  • Bulk (maximize throughput)                        │   │ │
│  │  └──────────────────────────────────────────────────────┘   │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                              │                                     │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │              AI/ML Decision Engine                           │ │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────┐ │ │
│  │  │  RL Agent       │  │  LSTM           │  │  MAB        │ │ │
│  │  │  (Path Select)  │  │  (Predictor)    │  │  (Adaptive) │ │ │
│  │  │                 │  │                 │  │             │ │ │
│  │  │  • DQN/PPO      │  │  • RTT forecast │  │  • UCB      │ │ │
│  │  │  • Reward       │  │  • Loss predict │  │  • Thompson │ │ │
│  │  │  • Policy       │  │  • BW estimate  │  │  • Epsilon-g│ │ │
│  │  └─────────────────┘  └─────────────────┘  └─────────────┘ │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                              │                                     │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │               MP-QUIC Transport Layer                        │ │
│  │  ┌──────────────────────────────────────────────────────┐   │ │
│  │  │  Connection Manager:                                 │   │ │
│  │  │  • Multi-path establishment                          │   │ │
│  │  │  • Path monitoring                                   │   │ │
│  │  │  • Flow control per path                             │   │ │
│  │  └──────────────────────────────────────────────────────┘   │ │
│  │  ┌──────────────────────────────────────────────────────┐   │ │
│  │  │  Stream Multiplexer:                                 │   │ │
│  │  │  • Packet scheduling                                 │   │ │
│  │  │  • Path assignment                                   │   │ │
│  │  │  • Retransmission strategy                           │   │ │
│  │  └──────────────────────────────────────────────────────┘   │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                              │                                     │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │              Monitoring & Telemetry                         │ │
│  │  ┌──────────────────────────────────────────────────────┐   │ │
│  │  │  Metrics Collection:                                  │   │ │
│  │  │  • RTT (min, avg, max, variance)                      │   │ │
│  │  │  • Packet loss rate                                   │   │ │
│  │  │  • Available bandwidth                                │   │ │
│  │  │  • Throughput per path                                │   │ │
│  │  │  • Queue depth                                        │   │ │
│  │  │  • Jitter                                             │   │ │
│  │  └──────────────────────────────────────────────────────┘   │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                    │
└──────────────────────────────────────────────────────────────────┘
                               │
         ┌─────────────────────┴─────────────────────┐
         │                                           │
    ┌────▼────┐                                 ┌────▼────┐
    │  ISP0   │                                 │  ISP1   │
    │  Path   │                                 │  Path   │
    │         │                                 │         │
    │ RTT: ?  │                                 │ RTT: ?  │
    │ BW:  ?  │                                 │ BW:  ?  │
    │ Loss: ? │                                 │ Loss: ? │
    └─────────┘                                 └─────────┘
```

---

## AI/ML Components

### 1. Reinforcement Learning Agent (Path Scheduler)

**Purpose**: Learn optimal path selection strategies through trial and error.

**Algorithm Options**:

| Algorithm | Pros | Cons | Use Case |
|-----------|------|------|----------|
| **DQN** (Deep Q-Network) | Simple, stable | Discrete actions only | Coarse-grained path selection |
| **PPO** (Proximal Policy Optimization) | Continuous actions, stable | More complex | Fine-grained traffic splitting |
| **A3C** (Asynchronous Actor-Critic) | Fast training | Complex architecture | Large-scale training |
| **Dueling DQN** | Better value estimation | More parameters | State-rich environments |

**State Space** (what the RL agent sees):

```go
type State struct {
    // Path 0 metrics
    Path0_RTT        float32  // Current RTT
    Path0_RTTVar     float32  // RTT variance
    Path0_Bandwidth  float32  // Estimated bandwidth
    Path0_LossRate   float32  // Packet loss rate
    Path0_QueueDepth float32  // Queue occupancy

    // Path 1 metrics (same structure)
    Path1_RTT        float32
    Path1_RTTVar     float32
    Path1_Bandwidth  float32
    Path1_LossRate   float32
    Path1_QueueDepth float32

    // Relative metrics
    RTT_Diff         float32  // Path0_RTT - Path1_RTT
    BW_Diff          float32  // Path0_BW - Path1_BW

    // System state
    OutstandingBytes int32    // Unacked data
    CongestionWindow uint32   // Current CWND
}
```

**Action Space** (what the RL agent can do):

```go
// Discrete action space (for DQN)
type Action int

const (
    Action_Path0      Action = iota  // Use only path 0
    Action_Path1                      // Use only path 1
    Action_Split_80_20                // 80% path 0, 20% path 1
    Action_Split_50_50                // 50% each path
    Action_Split_20_80                // 20% path 0, 80% path 1
)

// Continuous action space (for PPO)
type ContinuousAction struct {
    Path0Weight float32  // 0.0 - 1.0
    Path1Weight float32  // 0.0 - 1.0 (should be 1 - Path0Weight)
}
```

**Reward Function** (what we want to optimize):

```go
type RewardConfig struct {
    ThroughputWeight float32  // 1.0 (important)
    LatencyWeight    float32  // -0.5 (lower is better)
    LossWeight       float32  // -2.0 (loss is bad)
    JitterWeight     float32  // -0.3 (stability matters)
    FairnessWeight   float32  // 0.5 (use both paths)
}

func CalculateReward(metrics Metrics, config RewardConfig) float64 {
    reward := 0.0

    // Maximize throughput (normalized to 0-1)
    reward += config.ThroughputWeight * (metrics.Throughput / MaxThroughput)

    // Minimize latency (inverse relationship)
    reward += config.LatencyWeight / (metrics.RTT + 1.0)

    // Penalize packet loss
    reward -= config.LossWeight * metrics.LossRate

    // Penalize jitter (RTT variance)
    reward -= config.JitterWeight * (metrics.RTTVar / MaxRTTVar)

    // Encourage fair path utilization
    balance := 1.0 - math.Abs(metrics.Path0Ratio - 0.5) * 2
    reward += config.FairnessWeight * balance

    return reward
}
```

**Implementation Sketch**:

```go
// agents/rl_agent.go
package agents

import (
    "math"
    "time"
)

type RLAgent struct {
    policy       *NeuralNetwork
    targetPolicy *NeuralNetwork
    replayBuffer *ExperienceBuffer
    epsilon      float32  // Exploration rate
    gamma        float32  // Discount factor
    alpha        float32  // Learning rate
}

type Experience struct {
    State     State
    Action    Action
    Reward    float64
    NextState State
    Done      bool
}

func NewRLAgent() *RLAgent {
    return &RLAgent{
        policy:       NewNeuralNetwork(StateSize, HiddenSize, ActionSize),
        targetPolicy: NewNeuralNetwork(StateSize, HiddenSize, ActionSize),
        replayBuffer: NewExperienceBuffer(100000),
        epsilon:      1.0,  // Start with full exploration
        gamma:        0.99, // High discount for long-term planning
        alpha:        0.001,
    }
}

func (a *RLAgent) SelectAction(state State) Action {
    // Epsilon-greedy exploration
    if rand.Float32() < a.epsilon {
        return randomAction()
    }

    // Exploit: choose best action according to policy
    qValues := a.policy.Predict(state)
    return argmax(qValues)
}

func (a *RLAgent) Train(batchSize int) {
    // Sample random minibatch from experience buffer
    batch := a.replayBuffer.Sample(batchSize)

    for _, exp := range batch {
        // Calculate target Q-value
        target := exp.Reward
        if !exp.Done {
            nextQ := a.targetPolicy.Predict(exp.NextState)
            target += a.gamma * max(nextQ)
        }

        // Update policy network
        currentQ := a.policy.Predict(exp.State)
        currentQ[exp.Action] = target

        a.policy.Train(exp.State, currentQ)
    }

    // Decay exploration rate
    a.epsilon *= 0.995
    if a.epsilon < 0.01 {
        a.epsilon = 0.01
    }

    // Periodically update target network
    a.updateTargetNetwork()
}

func (a *RLAgent) updateTargetNetwork() {
    // Soft update: target = τ * policy + (1-τ) * target
    tau := float32(0.001)
    // ... implementation
}
```

---

### 2. LSTM Predictor (Congestion Forecasting)

**Purpose**: Predict network conditions 5-10 seconds into the future to enable proactive path switching.

**Architecture**:

```python
# models/lstm_predictor.py
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers

def build_lstm_predictor(input_shape, output_horizon):
    """
    Build LSTM model for time series prediction.

    Args:
        input_shape: (timesteps, features) - e.g., (30, 5)
        output_horizon: Number of future timesteps to predict

    Returns:
        Compiled Keras model
    """
    model = keras.Sequential([
        # Input layer
        layers.Input(shape=input_shape),

        # First LSTM layer (returns sequences for stacking)
        layers.LSTM(128, return_sequences=True),
        layers.Dropout(0.2),
        layers.BatchNormalization(),

        # Second LSTM layer
        layers.LSTM(64, return_sequences=False),
        layers.Dropout(0.2),
        layers.BatchNormalization(),

        # Dense layers for prediction
        layers.Dense(32, activation='relu'),
        layers.Dropout(0.1),

        # Output: predict RTT and loss for future timesteps
        layers.Dense(output_horizon * 2)  # 2 metrics × horizon
    ])

    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=0.001),
        loss='mse',
        metrics=['mae']
    )

    return model

# Usage
model = build_lstm_predictor(input_shape=(30, 5), output_horizon=5)
model.summary()

"""
Model architecture:
_________________________________________________________________
Layer (type)                 Output Shape              Param #
=================================================================
lstm (LSTM)                  (None, 30, 128)           68608
dropout (Dropout)            (None, 30, 128)           0
batch_normalization          (None, 30, 128)           512
lstm_1 (LSTM)                (None, 64)                49216
dropout_1 (Dropout)          (None, 64)                0
batch_normalization_1        (None, 64)                256
dense (Dense)                (None, 32)                2080
dropout_2 (Dropout)          (None, 32)                0
dense_1 (Dense)              (None, 10)                330
=================================================================
Total params: 121,002
Trainable params: 120,482
Non-trainable params: 520
"""
```

**Training Pipeline**:

```python
# train_lstm.py
import numpy as np
from models.lstm_predictor import build_lstm_predictor

# Load preprocessed data (from data generation doc)
X_train = np.load('data/processed/X_train.npy')
y_train = np.load('data/processed/y_train.npy')
X_val = np.load('data/processed/X_val.npy')
y_val = np.load('data/processed/y_val.npy')

# Build model
model = build_lstm_predictor(input_shape=(30, 5), output_horizon=5)

# Callbacks for training
callbacks = [
    keras.callbacks.EarlyStopping(
        monitor='val_loss',
        patience=10,
        restore_best_weights=True
    ),
    keras.callbacks.ReduceLROnPlateau(
        monitor='val_loss',
        factor=0.5,
        patience=5,
        min_lr=1e-6
    ),
    keras.callbacks.ModelCheckpoint(
        'models/lstm_predictor.h5',
        save_best_only=True,
        monitor='val_loss'
    ),
    keras.callbacks.TensorBoard(
        log_dir='logs/lstm_training',
        histogram_freq=1
    )
]

# Train
history = model.fit(
    X_train, y_train.reshape(-1, 10),
    validation_data=(X_val, y_val.reshape(-1, 10)),
    epochs=100,
    batch_size=64,
    callbacks=callbacks,
    verbose=1
)

# Evaluate
test_loss, test_mae = model.evaluate(X_test, y_test.reshape(-1, 10))
print(f"Test MAE: {test_mae:.4f}")
```

**Inference**:

```python
# Using the predictor for proactive decisions
def proactive_path_selection(lstm_model, current_metrics):
    """
    Use LSTM predictions to select paths proactively.

    Args:
        lstm_model: Trained LSTM model
        current_metrics: Last 30 timesteps of metrics

    Returns:
        Recommended path assignment
    """
    # Predict next 5 seconds
    predictions = lstm_model.predict(current_metrics.reshape(1, 30, 5))

    # Extract predicted RTT and loss for both paths
    pred_rtt = predictions[:, :5]    # First 5 values
    pred_loss = predictions[:, 5:]   # Last 5 values

    # Calculate expected performance score
    path0_score = np.mean(pred_rtt[:, 0]) * (1 + np.mean(pred_loss[:, 0]))
    path1_score = np.mean(pred_rtt[:, 1]) * (1 + np.mean(pred_loss[:, 1]))

    # Select path with better predicted performance
    if path0_score < path1_score:
        return 0  # Use path 0
    else:
        return 1  # Use path 1
```

---

### 3. Multi-Armed Bandit (Adaptive Scheduler)

**Purpose**: Fast adaptation to changing network conditions using exploration-exploitation balance.

**Algorithm**: Upper Confidence Bound (UCB)

```go
// agents/mab_scheduler.go
package agents

import (
    "math"
    "sort"
)

// MABArm represents a single path in multi-armed bandit
type MABArm struct {
    PathID      int
    PullCount   int     // Number of times this path was used
    TotalReward float64 // Cumulative reward
    AvgReward   float64 // Average reward
}

// UCBBandit implements Upper Confidence Bound algorithm
type UCBBandit struct {
    arms      []*MABArm
    totalCount int
    c         float64 // Exploration parameter (typically sqrt(2))
}

func NewUCBBandit(numArms int) *UCBBandit {
    bandit := &UCBBandit{
        arms: make([]*MABArm, numArms),
        c:    math.Sqrt(2),
    }

    for i := 0; i < numArms; i++ {
        bandit.arms[i] = &MABArm{PathID: i}
    }

    return bandit
}

// SelectArm chooses which path to use based on UCB algorithm
func (b *UCBBandit) SelectArm() int {
    // First, ensure each arm has been tried at least once
    for _, arm := range b.arms {
        if arm.PullCount == 0 {
            return arm.PathID
        }
    }

    // Calculate UCB for each arm and select max
    bestArm := b.arms[0]
    bestUCB := b.calculateUCB(bestArm, b.totalCount)

    for _, arm := range b.arms[1:] {
        ucb := b.calculateUCB(arm, b.totalCount)
        if ucb > bestUCB {
            bestArm = arm
            bestUCB = ucb
        }
    }

    return bestArm.PathID
}

// calculateUCB computes the upper confidence bound
func (b *UCBBandit) calculateUCB(arm *MABArm, totalPulls int) float64 {
    // UCB = average_reward + c * sqrt(ln(total_pulls) / pulls)
    exploration := math.Sqrt(math.Log(float64(totalPulls)) / float64(arm.PullCount))
    return arm.AvgReward + b.c*exploration
}

// Update reward feedback after using a path
func (b *UCBBandit) Update(armID int, reward float64) {
    arm := b.arms[armID]
    arm.PullCount++
    arm.TotalReward += reward
    arm.AvgReward = arm.TotalReward / float64(arm.PullCount)
    b.totalCount++
}
```

**Thompson Sampling (Alternative)**:

```go
// Thompson sampling for Bernoulli rewards (success/failure)
type ThompsonSamplingBandit struct {
    arms []struct {
        Alpha int // Success count
        Beta  int // Failure count
    }
}

func NewThompsonSamplingBandit(numArms int) *ThompsonSamplingBandit {
    bandit := &ThompsonSamplingBandit{
        arms: make([]struct{ Alpha, Beta int }, numArms),
    }
    // Initialize with Beta(1, 1) prior
    for i := range bandit.arms {
        bandit.arms[i].Alpha = 1
        bandit.arms[i].Beta = 1
    }
    return bandit
}

func (b *ThompsonSamplingBandit) SelectArm() int {
    bestArm := 0
    bestSample := 0.0

    for i, arm := range b.arms {
        // Sample from Beta distribution
        sample := betaSample(arm.Alpha, arm.Beta)
        if sample > bestSample {
            bestArm = i
            bestSample = sample
        }
    }

    return bestArm
}

func (b *ThompsonSamplingBandit) Update(armID int, success bool) {
    if success {
        b.arms[armID].Alpha++
    } else {
        b.arms[armID].Beta++
    }
}

func betaSample(alpha, beta int) float64 {
    // Use gamma distribution to sample from Beta
    // Implementation varies by library
    u := gammaSample(float64(alpha), 1.0)
    v := gammaSample(float64(beta), 1.0)
    return u / (u + v)
}
```

---

### 4. QoS-Aware Router

**Purpose**: Classify and route traffic based on application requirements.

```go
// qos/router.go
package qos

import (
    "strings"
)

type StreamClass int

const (
    ClassInteractive StreamClass = iota // Gaming, VoIP
    ClassStreaming                       // Video, audio
    ClassBulk                            // File transfer, updates
    ClassBackground                      // Sync, downloads
)

type Stream struct {
    ID       int
    Class    StreamClass
    Priority int
}

type QoSRouter struct {
    classifiers map[string]StreamClass
}

func NewQoSRouter() *QoSRouter {
    return &QoSRouter{
        classifiers: map[string]StreamClass{
            "voip":        ClassInteractive,
            "gaming":      ClassInteractive,
            "video":       ClassStreaming,
            "audio":       ClassStreaming,
            "download":    ClassBulk,
            "upload":      ClassBulk,
            "sync":        ClassBackground,
            "backup":      ClassBackground,
        },
    }
}

func (r *QoSRouter) ClassifyStream(metadata StreamMetadata) StreamClass {
    // Classify based on various heuristics
    if class, ok := r.classifiers[strings.ToLower(metadata.Type)]; ok {
        return class
    }

    // Default classification based on port/pattern
    if metadata.Port == 443 || metadata.Port == 80 {
        return ClassStreaming  // Assume web streaming
    }

    if metadata.Size > 100_000_000 {  // > 100MB
        return ClassBulk
    }

    return ClassStreaming  // Default
}

func (r *QoSRouter) SelectPath(class StreamClass, metrics []PathMetric) int {
    switch class {
    case ClassInteractive:
        // Minimize latency: choose path with lowest RTT
        return argmin(metrics, func(m PathMetric) float64 {
            return m.RTT
        })

    case ClassStreaming:
        // Minimize jitter and loss: choose stable path
        return argmin(metrics, func(m PathMetric) float64 {
            return m.RTTVar + m.LossRate*100
        })

    case ClassBulk:
        // Maximize throughput: choose path with highest bandwidth
        return argmax(metrics, func(m PathMetric) float64 {
            return m.Bandwidth
        })

    case ClassBackground:
        // Use less-utilized path for load balancing
        return argmin(metrics, func(m PathMetric) float64 {
            return m.UsedCapacity
        })

    default:
        return 0
    }
}

func argmin(metrics []PathMetric, selector func(PathMetric) float64) int {
    best := 0
    bestVal := selector(metrics[0])
    for i := 1; i < len(metrics); i++ {
        if val := selector(metrics[i]); val < bestVal {
            best, bestVal = i, val
        }
    }
    return best
}

func argmax(metrics []PathMetric, selector func(PathMetric) float64) int {
    best := 0
    bestVal := selector(metrics[0])
    for i := 1; i < len(metrics); i++ {
        if val := selector(metrics[i]); val > bestVal {
            best, bestVal = i, val
        }
    }
    return best
}
```

---

## Implementation Roadmap

### Phase 1: Foundation (2-3 weeks)

**Objectives**:
- Set up basic multipath QUIC infrastructure
- Implement metrics collection
- Create baseline scheduler

**Tasks**:
- [ ] Extend quic-go for multipath support
  - [ ] Dual connection establishment (one per path)
  - [ ] Path identification and tracking
  - [ ] Stream-to-path mapping
- [ ] Implement path monitoring
  - [ ] RTT measurement per path
  - [ ] Loss rate tracking
  - [ ] Bandwidth estimation
- [ ] Build telemetry system
  - [ ] Metrics collector (see `telemetry/collector.go`)
  - [ ] Data export pipeline
  - [ ] Logging and visualization
- [ ] Create baseline scheduler
  - [ ] Round-robin implementation
  - [ ] Lowest-RTT scheduler
  - [ ] Performance comparison framework

**Deliverables**:
- Working multipath QUIC setup in simulator
- Metrics collection pipeline
- Baseline performance benchmarks

**Dependencies**:
- quic-go source code
- Simulator environment
- Basic Go tooling

---

### Phase 2: ML Infrastructure (2-3 weeks)

**Objectives**:
- Set up ML development environment
- Build data pipeline
- Implement model serving

**Tasks**:
- [ ] Python ML environment
  - [ ] Install TensorFlow/PyTorch
  - [ ] Set up Jupyter/VSCode for development
  - [ ] Configure GPU (if available)
- [ ] Data pipeline
  - [ ] Data collection scripts (see AI-MP-QUIC-DATA-GENERATION.md)
  - [ ] Preprocessing pipeline (`data/preprocess.py`)
  - [ ] Feature engineering and normalization
- [ ] Model serving
  - [ ] Go-Python RPC bridge (gRPC/HTTP)
  - [ ] Model versioning system
  - [ ] A/B testing framework
- [ ] Training infrastructure
  - [ ] Automated training scripts
  - [ ] Hyperparameter tuning
  - [ ] Model evaluation metrics

**Deliverables**:
- Working ML environment
- Automated data pipeline
- Model inference server

**Dependencies**:
- Python 3.9+
- TensorFlow 2.x or PyTorch 1.x
- Docker for model serving

---

### Phase 3: LSTM Predictor (3-4 weeks)

**Objectives**:
- Train LSTM model for congestion prediction
- Integrate predictions into scheduler
- Validate predictive accuracy

**Tasks**:
- [ ] Data generation for LSTM
  - [ ] Run simulator scenarios (100+ combinations)
  - [ ] Collect time-series metrics
  - [ ] Generate synthetic data supplements
- [ ] Model development
  - [ ] Build LSTM architecture (`models/lstm_predictor.py`)
  - [ ] Train on collected data
  - [ ] Validate and tune hyperparameters
- [ ] Integration
  - [ ] Deploy inference service
  - [ ] Integrate with Go scheduler
  - [ ] Implement proactive path switching
- [ ] Evaluation
  - [ ] Measure prediction accuracy
  - [ ] Compare reactive vs proactive scheduling
  - [ ] Document improvements

**Deliverables**:
- Trained LSTM model
- Prediction service
- Performance evaluation report

**Success Criteria**:
- MAE < 0.05 (normalized)
- Prediction time < 10ms
- Measurable performance improvement over reactive

---

### Phase 4: RL Agent (4-6 weeks)

**Objectives**:
- Implement RL training environment
- Train DQN agent for path scheduling
- Deploy and evaluate

**Tasks**:
- [ ] Environment setup
  - [ ] Create OpenAI Gym environment
  - [ ] Implement state/action/reward definitions
  - [ ] Add simulator integration
- [ ] RL development
  - [ ] Implement DQN algorithm
  - [ ] Set up replay buffer and target network
  - [ ] Configure exploration strategy
- [ ] Training
  - [ ] Run training in simulator
  - [ ] Monitor convergence
  - [ ] Tune hyperparameters
- [ ] Deployment
  - [ ] Deploy trained model
  - [ ] Implement online learning (optional)
  - [ ] A/B test against baseline

**Deliverables**:
- Trained RL model
- Training code and logs
- Performance comparison

**Success Criteria**:
- Reward convergence in 10K-100K episodes
- 10-20% improvement over baseline throughput
- Stable policy (low variance)

---

### Phase 5: MAB Scheduler (2-3 weeks)

**Objectives**:
- Implement multi-armed bandit scheduler
- Compare with RL approach
- Hybrid implementation

**Tasks**:
- [ ] Algorithm implementation
  - [ ] UCB algorithm
  - [ ] Thompson sampling
  - [ ] Epsilon-greedy baseline
- [ ] Integration
  - [ ] Real-time reward feedback
  - [ ] Arm selection logic
  - [ ] Performance tracking
- [ ] Evaluation
  - [ ] Compare convergence speed (MAB vs RL)
  - [ ] Measure steady-state performance
  - [ ] Test adaptation to network changes
- [ ] Hybrid scheduler
  - [ ] Combine MAB (fast) + RL (optimal)
  - [ ] Implement warm-start strategies

**Deliverables**:
- MAB scheduler implementation
- Performance comparison
- Hybrid scheduler

**Success Criteria**:
- Faster convergence than RL (< 1K episodes)
- Competitive steady-state performance

---

### Phase 6: QoS Integration (2-3 weeks)

**Objectives**:
- Implement stream classification
- Application-aware routing
- Priority scheduling

**Tasks**:
- [ ] Classification
  - [ ] Port-based classification
  - [ ] Size-based heuristics
  - [ ] ML-based classification (optional)
- [ ] Routing logic
  - [ ] Per-class path selection
  - [ ] Priority queuing
  - [ ] Resource allocation
- [ ] Integration
  - [ ] Connect with all schedulers
  - [ ] Add configuration interface
  - [ ] Implement policy overrides

**Deliverables**:
- QoS-aware router
- Configuration system
- Documentation

---

### Phase 7: Training & Optimization (3-4 weeks)

**Objectives**:
- Comprehensive model training
- Hyperparameter optimization
- Production preparation

**Tasks**:
- [ ] Large-scale training
  - [ ] Generate extensive dataset
  - [ ] Train all models
  - [ ] Cross-validation
- [ ] Optimization
  - [ ] Hyperparameter search (grid/bayesian)
  - [ ] Model pruning/quantization
  - [ ] Inference optimization
- [ ] Robustness testing
  - [ ] Adversarial scenarios
  - [ ] Edge case handling
  - [ ] Failure recovery
- [ ] Documentation
  - [ ] Model cards
  - [ ] Training procedures
  - [ ] Deployment guides

**Deliverables**:
- Production-ready models
- Complete documentation
- Test suite

---

### Phase 8: Evaluation (2-3 weeks)

**Objectives**:
- Comprehensive performance evaluation
- Comparison with baselines
- Documentation of results

**Tasks**:
- [ ] Performance testing
  - [ ] Throughput measurements
  - [ ] Latency measurements
  - [ ] Fairness metrics
  - [ ] Stability analysis
- [ ] Comparison
  - [ ] vs round-robin
  - [ ] vs lowest-RTT
  - [ ] vs weighted fair queuing
  - [ ] vs single-path QUIC
- [ ] Scenarios
  - [ ] Static conditions
  - [ ] Dynamic conditions
  - [ ] Asymmetric paths
  - [ ] Path failures
- [ ] Analysis
  - [ ] Statistical significance
  - [ ] Reproducibility
  - [ ] Case studies

**Deliverables**:
- Performance report
- Comparison charts
- Research paper (optional)

**Success Criteria**:
- 20-30% throughput improvement over single-path
- 15-25% latency improvement over single-path
- Graceful handling of path failures

---

## Technical Stack

### Core Components

| Component | Technology | Rationale |
|-----------|------------|-----------|
| **QUIC Library** | quic-go | Production-ready, well-maintained, Go-native |
| **ML Framework** | TensorFlow 2.x | Rich ecosystem, production support, TF Serving |
| **Alternative ML** | PyTorch | Research-friendly, easier debugging |
| **RL Library** | RLlib (Ray) or Stable Baselines3 | Battle-tested algorithms |
| **Data Processing** | Pandas, NumPy | Standard Python stack |
| **Visualization** | TensorBoard, Matplotlib | Training monitoring |
| **RPC/IPC** | gRPC | Efficient Go-Python communication |
| **Metrics** | Prometheus | Industry standard, integrations |
| **Logging** | Structured logging (JSON) | Machine-readable logs |
| **Configuration** | YAML/TOML | Human-readable config |

### Development Tools

```yaml
# Environment setup
tools:
  - go: 1.21+           # For QUIC implementation
  - python: 3.9+        # For ML models
  - docker: latest      # For model serving
  - git: latest         # Version control

# Python packages
python_packages:
  - tensorflow==2.15
  - pandas==2.1
  - numpy==1.24
  - grpcio==1.60
  - prometheus-client==0.19
  - gymnasium==0.29     # For RL environment
  - stable-baselines3==2.2

# Go modules
go_modules:
  - github.com/quic-go/quic-go
  - google.golang.org/grpc
  - github.com/prometheus/client_golang
```

---

## Key Components

### Component 1: Path Manager

```go
// mpquic/path_manager.go
package mpquic

import (
    "context"
    "sync"
    "time"
)

type PathManager struct {
    mu      sync.RWMutex
    paths   map[int]*Path
    monitor *PathMonitor
}

type Path struct {
    ID          int
    LocalAddr   string
    RemoteAddr  string
    Conn        *quic.Conn
    Active      bool
    Metrics     PathMetrics
    LastUpdated time.Time
}

type PathMetrics struct {
    RTT           float64
    RTTVar        float64
    Bandwidth     float64
    LossRate      float64
    Throughput    float64
    SendQueue     int
    RecvQueue     int
}

func NewPathManager() *PathManager {
    return &PathManager{
        paths:   make(map[int]*Path),
        monitor: NewPathMonitor(),
    }
}

func (pm *PathManager) AddPath(id int, conn *quic.Conn) error {
    pm.mu.Lock()
    defer pm.mu.Unlock()

    path := &Path{
        ID:          id,
        LocalAddr:   conn.LocalAddr().String(),
        RemoteAddr:  conn.RemoteAddr().String(),
        Conn:        conn,
        Active:      true,
        LastUpdated: time.Now(),
    }

    pm.paths[id] = path

    // Start monitoring this path
    pm.monitor.Start(path)

    return nil
}

func (pm *PathManager) GetPath(id int) (*Path, bool) {
    pm.mu.RLock()
    defer pm.mu.RUnlock()

    path, ok := pm.paths[id]
    return path, ok
}

func (pm *PathManager) GetAllMetrics() []PathMetrics {
    pm.mu.RLock()
    defer pm.mu.RUnlock()

    metrics := make([]PathMetrics, 0, len(pm.paths))
    for _, path := range pm.paths {
        if path.Active {
            metrics = append(metrics, path.Metrics)
        }
    }

    return metrics
}

func (pm *PathManager) RemovePath(id int) {
    pm.mu.Lock()
    defer pm.mu.Unlock()

    if path, ok := pm.paths[id]; ok {
        path.Active = false
        path.Conn.CloseWithError(0, "Path removed")
        delete(pm.paths, id)
    }
}

// Continuous monitoring
func (pm *PathManager) StartMonitoring(ctx context.Context) {
    ticker := time.NewTicker(1 * time.Second)
    defer ticker.Stop()

    for {
        select {
        case <-ctx.Done():
            return
        case <-ticker.C:
            pm.monitor.UpdateAll(pm.paths)
        }
    }
}
```

### Component 2: Stream Scheduler

```go
// mpquic/scheduler.go
package mpquic

import (
    "context"
)

type Scheduler interface {
    SelectStream(metrics []PathMetrics, stream Stream) (pathID int)
    UpdateReward(pathID int, reward float64)
}

type Stream struct {
    ID       int
    Class    StreamClass
    Priority int
    Size     int64
}

type StreamScheduler struct {
    pathManager *PathManager
    strategy    SchedulerStrategy
    qos         *QoSRouter
}

type SchedulerStrategy int

const (
    StrategyRoundRobin SchedulerStrategy = iota
    StrategyLowestRTT
    StrategyWeightedFair
    StrategyRL
    StrategyMAB
    StrategyHybrid
)

func NewStreamScheduler(pm *PathManager, strategy SchedulerStrategy) *StreamScheduler {
    return &StreamScheduler{
        pathManager: pm,
        strategy:    strategy,
        qos:         NewQoSRouter(),
    }
}

func (ss *StreamScheduler) Schedule(stream Stream) (int, *quic.Conn) {
    metrics := ss.pathManager.GetAllMetrics()

    var pathID int

    switch ss.strategy {
    case StrategyRoundRobin:
        pathID = ss.roundRobin(metrics, stream)
    case StrategyLowestRTT:
        pathID = ss.lowestRTT(metrics, stream)
    case StrategyWeightedFair:
        pathID = ss.weightedFair(metrics, stream)
    case StrategyRL:
        pathID = ss.rlScheduling(metrics, stream)
    case StrategyMAB:
        pathID = ss.mabScheduling(metrics, stream)
    case StrategyHybrid:
        pathID = ss.hybridScheduling(metrics, stream)
    default:
        pathID = 0
    }

    path, ok := ss.pathManager.GetPath(pathID)
    if !ok || !path.Active {
        // Fallback to any active path
        for _, p := range ss.pathManager.paths {
            if p.Active {
                return p.ID, p.Conn
            }
        }
    }

    return pathID, path.Conn
}

func (ss *StreamScheduler) roundRobin(metrics []PathMetrics, stream Stream) int {
    // Simple round-robin across active paths
    return stream.ID % len(metrics)
}

func (ss *StreamScheduler) lowestRTT(metrics []PathMetrics, stream Stream) int {
    bestPath := 0
    bestRTT := metrics[0].RTT

    for i, m := range metrics {
        if m.RTT < bestRTT {
            bestPath = i
            bestRTT = m.RTT
        }
    }

    return bestPath
}

func (ss *StreamScheduler) weightedFair(metrics []PathMetrics, stream Stream) int {
    // Distribute traffic based on available bandwidth
    totalBW := 0.0
    for _, m := range metrics {
        totalBW += m.Bandwidth
    }

    target := rand.Float64() * totalBW
    cumulative := 0.0

    for i, m := range metrics {
        cumulative += m.Bandwidth
        if cumulative >= target {
            return i
        }
    }

    return len(metrics) - 1
}

func (ss *StreamScheduler) rlScheduling(metrics []PathMetrics, stream Stream) int {
    // Get state representation
    state := BuildState(metrics, stream)

    // Query RL agent
    action := rlAgent.SelectAction(state)

    return int(action)
}

func (ss *StreamScheduler) mabScheduling(metrics []PathMetrics, stream Stream) int {
    return mabBandit.SelectArm()
}

func (ss *StreamScheduler) hybridScheduling(metrics []PathMetrics, stream Stream) int {
    // Use QoS classification first
    class := ss.qos.ClassifyStream(stream)
    qosPath := ss.qos.SelectPath(class, metrics)

    // Blend with RL decision
    rlState := BuildState(metrics, stream)
    rlPath := rlAgent.SelectAction(rlState)

    // Decide based on confidence
    if rlAgent.Confidence(rlState) > 0.8 {
        return rlPath
    }

    // Weighted decision
    if rand.Float64() > 0.5 {
        return qosPath
    }
    return rlPath
}
```

### Component 3: ML Model Server

```python
# serving/model_server.py
from flask import Flask, request, jsonify
import numpy as np
import tensorflow as tf
from models.lstm_predictor import build_lstm_predictor

app = Flask(__name__)

# Load models at startup
lstm_model = tf.keras.models.load_model('models/lstm_predictor.h5')
rl_agent = None  # Load RL agent if needed

@app.route('/predict', methods=['POST'])
def predict():
    """
    Predict network conditions using LSTM model.

    Expected JSON payload:
    {
        "metrics": [[rtt0, rtt_var0, bw0, loss0, thr0], ...]  # 30 timesteps
    }
    """
    data = request.json
    metrics = np.array(data['metrics'])

    # Ensure correct shape
    if metrics.shape != (30, 5):
        return jsonify({'error': f'Invalid shape: {metrics.shape}, expected (30, 5)'}), 400

    # Make prediction
    prediction = lstm_model.predict(metrics.reshape(1, 30, 5))

    # Return predicted metrics for next 5 timesteps
    return jsonify({
        'predictions': prediction.tolist(),
        'rtt_forecast': prediction[:, :5].tolist(),
        'loss_forecast': prediction[:, 5:].tolist()
    })

@app.route('/select_path', methods=['POST'])
def select_path():
    """
    Select best path using RL agent.

    Expected JSON payload:
    {
        "state": {
            "path0_rtt": 50.2,
            "path0_bw": 100.0,
            "path0_loss": 0.001,
            "path1_rtt": 60.1,
            "path1_bw": 80.0,
            "path1_loss": 0.002,
            ...
        }
    }
    """
    data = request.json
    state = data['state']

    # Query RL agent
    action = rl_agent.select_action(state)

    return jsonify({
        'path_id': int(action),
        'confidence': float(rl_agent.confidence(state))
    })

@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'healthy'})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=False)
```

### Go Client for ML Server

```go
// serving/client.go
package serving

import (
    "bytes"
    "encoding/json"
    "net/http"
    "time"
)

type MLClient struct {
    baseURL    string
    httpClient *http.Client
}

type PredictionRequest struct {
    Metrics [][]float64 `json:"metrics"`
}

type PredictionResponse struct {
    Predictions   [][]float64 `json:"predictions"`
    RTTForecast   [][]float64 `json:"rtt_forecast"`
    LossForecast  [][]float64 `json:"loss_forecast"`
}

func NewMLClient(baseURL string) *MLClient {
    return &MLClient{
        baseURL: baseURL,
        httpClient: &http.Client{
            Timeout: 100 * time.Millisecond,
        },
    }
}

func (c *MLClient) PredictMetrics(metrics [][]float64) (*PredictionResponse, error) {
    req := PredictionRequest{Metrics: metrics}
    body, _ := json.Marshal(req)

    resp, err := c.httpClient.Post(
        c.baseURL+"/predict",
        "application/json",
        bytes.NewBuffer(body),
    )
    if err != nil {
        return nil, err
    }
    defer resp.Body.Close()

    var result PredictionResponse
    if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
        return nil, err
    }

    return &result, nil
}
```

---

## Training & Evaluation

### Training Pipeline

```bash
# scripts/train_all.sh

set -e

echo "=== AI-MP-QUIC Training Pipeline ==="

# 1. Generate data (if not already done)
echo "Step 1: Generating training data..."
python3 data/generate_synthetic.py --count 1000 --duration 300
./scripts/generate-training-data.sh

# 2. Preprocess data
echo "Step 2: Preprocessing data..."
python3 data/preprocess.py

# 3. Train LSTM predictor
echo "Step 3: Training LSTM predictor..."
python3 models/train_lstm.py \
    --data-dir data/processed \
    --epochs 100 \
    --batch-size 64 \
    --output-dir models/lstm

# 4. Train RL agent
echo "Step 4: Training RL agent..."
python3 models/train_rl.py \
    --env mpquic-v0 \
    --total-timesteps 1000000 \
    --output-dir models/rl

# 5. Evaluate models
echo "Step 5: Evaluating models..."
python3 models/evaluate.py \
    --lstm-model models/lstm/best.h5 \
    --rl-model models/rl/best.zip \
    --output-dir results

echo "Training complete!"
```

### Evaluation Metrics

| Category | Metric | Target | Measurement |
|----------|--------|--------|-------------|
| **Throughput** | Aggregate throughput | > 120% single-path | `iperf3` measurements |
| **Latency** | Tail latency (p99) | < 80% single-path | RTT samples |
| **Loss** | Packet loss rate | < 1% total | Loss tracking |
| **Fairness** | Jain's Fairness Index | > 0.9 | Path utilization |
| **Convergence** | Episodes to convergence | < 10K (RL) | Training logs |
| **Prediction** | LSTM MAE | < 0.05 | Validation set |
| **Adaptation** | Response time to changes | < 5s | Scenario tests |
| **Overhead** | CPU/memory usage | < 20% | Resource monitoring |

### Benchmarking Script

```python
# evaluation/benchmark.py
import time
import numpy as np
from collections import defaultdict

class Benchmark:
    def __init__(self, scenarios):
        self.scenarios = scenarios
        self.results = defaultdict(dict)

    def run_scenario(self, scenario, scheduler):
        """Run a single scenario with given scheduler"""
        start = time.time()

        # Run simulator with scheduler
        metrics = self.simulator.run(
            scenario=scenario,
            scheduler=scheduler,
            duration=300
        )

        duration = time.time() - start

        return {
            'throughput': np.mean(metrics['throughput']),
            'latency': np.percentile(metrics['rtt'], 99),
            'loss': np.mean(metrics['loss']),
            'fairness': self.calculate_fairness(metrics),
            'duration': duration
        }

    def compare_schedulers(self, scenario):
        """Compare all schedulers on a scenario"""
        schedulers = [
            'single-path',
            'round-robin',
            'lowest-rtt',
            'rl-based',
            'mab-based',
            'hybrid'
        ]

        results = {}
        for scheduler in schedulers:
            print(f"Running {scheduler} on {scenario}...")
            results[scheduler] = self.run_scenario(scenario, scheduler)

        return results

    def calculate_fairness(self, metrics):
        """Jain's Fairness Index"""
        allocations = np.array([
            metrics['path0_throughput'],
            metrics['path1_throughput']
        ])
        return (np.sum(allocations) ** 2) / (len(allocations) * np.sum(allocations ** 2))

# Usage
benchmark = Benchmark(scenarios=[
    'low_latency_both',
    'asymmetric_good_bad',
    'congested_path0',
    'both_congested'
])

for scenario in benchmark.scenarios:
    results = benchmark.compare_schedulers(scenario)
    benchmark.results[scenario] = results

# Generate report
benchmark.generate_report('results/benchmark_report.json')
```

---

## Deployment Strategy

### Development Environment

```yaml
# docker-compose.dev.yml
version: '3.8'

services:
  quic-endpoint:
    build: ./my-quic-client
    environment:
      - ROLE=client
      - ENABLE_MP_QUIC=true
      - ML_SERVER_URL=http://ml-server:5000
    networks:
      - leftnet0
      - leftnet1
    depends_on:
      - ml-server

  ml-server:
    build: ./serving
    ports:
      - "5000:5000"
    volumes:
      - ./models:/models
    environment:
      - MODEL_PATH=/models
```

### Production Deployment

```go
// deployment/deployment.go
package main

import (
    "context"
    "log"
    "os"
    "os/signal"
    "syscall"
)

type AIMPQUICServer struct {
    pathManager   *mpquic.PathManager
    scheduler     *mpquic.StreamScheduler
    mlClient      *serving.MLClient
    metrics       *telemetry.DataCollector
    config        Config
}

type Config struct {
    MLServerURL        string  `json:"ml_server_url"`
    EnableRL           bool    `json:"enable_rl"`
    EnableLSTM         bool    `json:"enable_lstm"`
    EnableMAB          bool    `json:"enable_mab"`
    DefaultStrategy    string  `json:"default_strategy"`
    DataCollectionPath string  `json:"data_collection_path"`
}

func main() {
    // Load configuration
    config := loadConfig("config/production.json")

    // Initialize components
    server := &AIMPQUICServer{
        pathManager: mpquic.NewPathManager(),
        mlClient:    serving.NewMLClient(config.MLServerURL),
        metrics:     telemetry.NewDataCollector(config.DataCollectionPath),
    }

    // Initialize scheduler
    server.scheduler = mpquic.NewStreamScheduler(
        server.pathManager,
        mpquic.StrategyHybrid,
    )

    // Start server
    ctx, cancel := context.WithCancel(context.Background())
    defer cancel()

    go server.Start(ctx)

    // Wait for shutdown signal
    sigChan := make(chan os.Signal, 1)
    signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)
    <-sigChan

    log.Println("Shutting down...")
    server.Shutdown()
}

func (s *AIMPQUICServer) Start(ctx context.Context) {
    // Start monitoring
    go s.pathManager.StartMonitoring(ctx)

    // Start metrics collection
    go s.collectMetrics(ctx)

    // Start QUIC listener
    s.startQUICListener()
}

func (s *AIMPQUICServer) collectMetrics(ctx context.Context) {
    ticker := time.NewTicker(1 * time.Second)
    defer ticker.Stop()

    for {
        select {
        case <-ctx.Done():
            return
        case <-ticker.C:
            metrics := s.pathManager.GetAllMetrics()
            for _, m := range metrics {
                s.metrics.Record(telemetry.PathMetrics{
                    Timestamp: time.Now(),
                    PathID:    m.PathID,
                    RTT:       m.RTT,
                    RTTVar:    m.RTTVar,
                    Bandwidth: m.Bandwidth,
                    LossRate:  m.LossRate,
                    Throughput: m.Throughput,
                })
            }
        }
    }
}

func (s *AIMPQUICServer) Shutdown() {
    s.metrics.Close()
    s.pathManager.CloseAll()
}
```

### Monitoring

```yaml
# monitoring/prometheus.yml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'mp-quic'
    static_configs:
      - targets: ['localhost:9090']
    metrics_path: /metrics
```

```go
// monitoring/metrics.go
package monitoring

import "github.com/prometheus/client_golang/prometheus"

var (
    throughputTotal = prometheus.NewGaugeVec(
        prometheus.GaugeOpts{
            Name: "mpquic_throughput_mbps",
            Help: "Total throughput across all paths",
        },
        []string{"path_id"},
    )

    latencyHistogram = prometheus.NewHistogramVec(
        prometheus.HistogramOpts{
            Name:    "mpquic_latency_ms",
            Help:    "Latency distribution per path",
            Buckets: prometheus.ExponentialBuckets(1, 2, 10),
        },
        []string{"path_id"},
    )

    lossRateGauge = prometheus.NewGaugeVec(
        prometheus.GaugeOpts{
            Name: "mpquic_loss_rate",
            Help: "Packet loss rate per path",
        },
        []string{"path_id"},
    )

    schedulerDecisions = prometheus.NewCounterVec(
        prometheus.CounterOpts{
            Name: "mpquic_scheduler_decisions_total",
            Help: "Total number of scheduling decisions",
        },
        []string{"strategy", "selected_path"},
    )
)

func init() {
    prometheus.MustRegister(throughputTotal)
    prometheus.MustRegister(latencyHistogram)
    prometheus.MustRegister(lossRateGauge)
    prometheus.MustRegister(schedulerDecisions)
}
```

---

## Success Metrics

### Technical Metrics

| Metric | Description | Target |
|--------|-------------|--------|
| **Throughput Gain** | Improvement vs single-path | 20-30% |
| **Latency Reduction** | Tail latency improvement | 15-25% |
| **Convergence Time** | Episodes to optimal policy | < 10K |
| **Prediction Accuracy** | LSTM MAE | < 0.05 |
| **Adaptation Speed** | Response to path changes | < 5s |
| **Resource Overhead** | CPU/memory usage | < 20% |
| **Failure Recovery** | Time to recover from path loss | < 1s |

### Research Contributions

If aiming for publication:

- Novel AI-QUIC integration approach
- Comprehensive evaluation methodology
- Reproducible experimental setup
- Comparison with multiple baselines
- Real-world applicability
- Open-source implementation

---

## References

### Standards

1. **QUIC RFC 9000**: [https://datatracker.ietf.org/doc/html/rfc9000](https://datatracker.ietf.org/doc/html/rfc9000)
2. **MP-QUIC Draft**: [https://datatracker.ietf.org/doc/draft-ietf-quic-multipath/](https://datatracker.ietf.org/doc/draft-ietf-quic-multipath/)
3. **HTTP/3 RFC 9114**: [https://datatracker.ietf.org/doc/html/rfc9114](https://datatracker.ietf.org/doc/html/rfc9114)

### Academic Papers

| Paper | Topic | Year |
|-------|-------|------|
| MPQUIC: A Multipath Extension of QUIC | MP-QUIC design | 2018 |
| Deep RL for Network Routing | RL in networking | 2018 |
| Congestion Control with RL | RL for congestion | 2019 |
| Learning to Route | RL for routing | 2019 |
| LSTM for Traffic Prediction | Time series forecasting | 2020 |

### Implementation Resources

- **quic-go**: [https://github.com/quic-go/quic-go](https://github.com/quic-go/quic-go)
- **TensorFlow**: [https://tensorflow.org](https://tensorflow.org)
- **Stable Baselines3**: [https://github.com/DLR-RM/stable-baselines3](https://github.com/DLR-RM/stable-baselines3)
- **RLlib**: [https://docs.ray.io/en/latest/rllib/](https://docs.ray.io/en/latest/rllib/)
- **Prometheus**: [https://prometheus.io](https://prometheus.io)

### Related Projects

- **MP-TCP**: [https://www Multipath-tcp.org](https://www.multipath-tcp.org)
- **QUIC Network Simulator**: [https://github.com/martenseemann/quic-network-simulator](https://github.com/martenseemann/quic-network-simulator)

---

## Project Timeline Summary

| Phase | Duration | Dependencies | Status |
|-------|----------|--------------|--------|
| Phase 1: Foundation | 2-3 weeks | Simulator ready | Pending |
| Phase 2: ML Infrastructure | 2-3 weeks | Phase 1 | Pending |
| Phase 3: LSTM Predictor | 3-4 weeks | Phase 2 | Pending |
| Phase 4: RL Agent | 4-6 weeks | Phase 2 | Pending |
| Phase 5: MAB Scheduler | 2-3 weeks | Phase 2 | Pending |
| Phase 6: QoS Integration | 2-3 weeks | Phase 1 | Pending |
| Phase 7: Training & Optimization | 3-4 weeks | Phases 3-5 | Pending |
| Phase 8: Evaluation | 2-3 weeks | All phases | Pending |

**Total Estimated Duration**: 20-27 weeks (~5-7 months)

---

**Document Version**: 1.0
**Last Updated**: 2025-01-17
**Status**: Draft - Ready for Implementation

---

## Next Steps

1. Review this plan and adjust based on specific requirements
2. Set up development environment (see Phase 1)
3. Begin data collection (see `AI-MP-QUIC-DATA-GENERATION.md`)
4. Implement baseline multipath scheduler
5. Start with LSTM predictor (easiest ML component)

**Ready to start? Pick a phase and begin!**
