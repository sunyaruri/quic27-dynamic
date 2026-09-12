# Paper Analysis Final Summary
## AI-Driven MP-QUIC Project

**Date**: 2026-01-17
**Status**: ✅ Complete
**Total Papers Analyzed**: 93

---

## Overview

This document summarizes the comprehensive analysis of 93 research papers related to networking, QUIC protocol, and machine learning applications for the AI-driven MP-QUIC project.

---

## Paper Organization

### Directory Structure

```
/home/ross/hafid/quic27/paper/organized/
├── mp-quic/              (5 papers) ⭐⭐⭐⭐⭐ CRITICAL
├── quic-protocol/        (16 papers) ⭐⭐⭐⭐ HIGH
├── ml-networking/        (12 papers) ⭐⭐⭐⭐ HIGH
├── iot-edge/             (8 papers) ⭐⭐⭐ MEDIUM
└── general-networking/   (52 papers) ⭐⭐⭐ MEDIUM
```

### Statistics

| Category | Count | ML Usage | Priority |
|----------|-------|----------|----------|
| MP-QUIC | 5 | 60% | ⭐⭐⭐⭐⭐ Critical |
| QUIC Protocol | 16 | 25% | ⭐⭐⭐⭐ High |
| ML + Networking | 12 | 100% | ⭐⭐⭐⭐ High |
| IoT/Edge | 8 | 62% | ⭐⭐⭐ Medium |
| General Networking | 52 | 48% | ⭐⭐⭐ Medium |
| **Total** | **93** | **52%** | - |

---

## Critical Papers for AI-Driven MP-QUIC (Must Read)

### 1. CC-OLIA: Dynamic Congestion Control for MPQUIC ⭐⭐⭐⭐⭐

**File**: `A_dynamic_congestion_control_algorithm_for_multipath_QUIC_....pdf`

**Publication**: Digital Communications and Networks 11 (2025) 1181–1191
**DOI**: 10.1016/j.dcan.2024.11.017

**Key Contributions**:
- **Packet Loss Classification (PLC)**: Distinguishes congestion loss from random loss
- **Coupled Slow-Start (CSS)**: Coordinates CWND growth across paths
- **Performance**: 34.7% improvement (shared bottleneck), 45.7% (non-shared bottleneck) vs OLIA

**Action Items**:
- [ ] Implement PLC mechanism for loss classification
- [ ] Study CSS algorithm for coordinated congestion control
- [ ] Extract reward function components for RL agent

---

### 2. FQ-SAT: Fuzzy Q-Learning MPQUIC Scheduler ⭐⭐⭐⭐⭐

**File**: `FQ-SAT__A_fuzzy_Q-learning_based_MPQUIC_scheduler_for_....pdf`

**Publication**: Computer Communications 226-227 (2024) 107924
**DOI**: 10.1016/j.comcom.2024.107924

**Key Contributions**:
- **Fuzzy Q-Learning**: Combines Q-learning with fuzzy logic for adaptive scheduling
- **Performance**: 3.2%-13.5% single-file download time reduction, 20.4% multi-file improvement
- **Approach**: State space includes RTT, bandwidth, loss rate; Action space = path selection

**Action Items**:
- [ ] Extract complete state/action space definition
- [ ] Study fuzzy logic membership functions
- [ ] Implement Q-learning baseline for comparison
- [ ] Replace Q-learning with DQN/PPO (our contribution)

---

### 3. Evaluating MPQUIC Schedulers in Dynamic Wireless Networks ⭐⭐⭐⭐⭐

**File**: `Evaluating_MPQUIC_schedulers_in_dynamic_wireless_....pdf`

**Publication**: Computer Networks 272 (2025) 111689
**DOI**: 10.1016/j.comnet.2025.111689

**Key Contributions**:
- **3D Mobility Models**: Random Waypoint 3D, RPGM 3D, Gauss-Markov 3D
- **Finding**: Learning schedulers (Q-ReLeS, Peekaboo) decrease in performance as dynamicity increases
- **Baseline Schedulers**: minRTT, BLEST, ECF, Round Robin
- **Performance**: Up to 17% packet loss rate reduction

**Action Items**:
- [ ] Implement 3D mobility models in ns-3 simulator
- [ ] Implement baseline schedulers (minRTT, BLEST, ECF)
- [ ] Address the gap: improve RL performance in dynamic conditions (our LSTM predictor)

---

### 4. Fine-grained HTTP/3 Prioritization via Reinforcement Learning ⭐⭐⭐⭐

**Category**: QUIC Protocol

**Key Contributions**:
- **Direct RL Application**: Reinforcement learning for HTTP/3 stream prioritization
- **Per-Stream Scheduling**: RL-based priority management

**Action Items**:
- [ ] Study stream prioritization mechanisms
- [ ] Extract RL state/action space for prioritization
- [ ] Apply similar approach to MP-QUIC stream scheduling

---

## High Priority Papers

### 5. MPR-QUIC: Partially Reliable Transmission ⭐⭐⭐⭐

**File**: `MPR-QUIC__Multi_path_partially_reliable_transmission_for_....pdf`

**DOI**: 10.1016/j.sysarc.2024.103195

**Key Findings**:
- **Video Streaming Focus**: Reduces rebuffering time by 70.3%
- **Performance**: 60-80% deadline miss decrease, 100% throughput increase
- **Schedulers**: Priority-based and deadline-based schedulers

**Action Items**:
- [ ] Study partial reliability mechanisms
- [ ] Implement QoS-aware deadline scheduling

---

### 6. QUIC on the Fast Lane ⭐⭐⭐⭐

**Category**: QUIC Protocol

**Publication**: Computer Communications 223 (2024)

**Key Findings**:
- **High-Speed Evaluation**: 50-6000 Mbit/s performance range
- **Buffer Sizing**: Recommendations for high-rate links
- **Implementation Comparison**: quiche vs msquic

---

### 7. Graph RL for SDN Routing ⭐⭐⭐⭐

**Category**: ML + Networking

**ML Technique**: Graph Neural Networks + Reinforcement Learning

**Key Contributions**:
- **GNN + RL**: Combines graph neural networks with RL for network-aware routing
- **SDN Integration**: Software-defined networking routing optimization

**Action Items**:
- [ ] Study GNN architectures for network state representation
- [ ] Extract reward function for routing optimization

---

## Machine Learning Techniques Identified

### Reinforcement Learning Algorithms

1. **Q-Learning** (FQ-SAT)
   - Value-based RL
   - Table-based state-action values
   - Simple, interpretable

2. **Deep Q-Network (DQN)**
   - Neural network approximation of Q-values
   - Better for large state spaces
   - **Our Choice**: Replace Q-learning in FQ-SAT

3. **Proximal Policy Optimization (PPO)**
   - Policy gradient method
   - Stable training
   - **Our Choice**: For advanced policy optimization

4. **Graph Reinforcement Learning**
   - GNN + RL combination
   - Network topology awareness

### Other ML Techniques

1. **Fuzzy Logic** (FQ-SAT)
   - Handles uncertainty
   - Rule-based inference
   - Good for parameter tuning

2. **LSTM Networks**
   - Time series prediction
   - **Our Innovation**: Predictive path quality forecasting
   - Forecast RTT and loss 5-10 seconds ahead

3. **Multi-Armed Bandit (MAB)**
   - UCB (Upper Confidence Bound)
   - Thompson Sampling
   - **Our Choice**: Fast adaptation component

---

## State/Action/Reward Spaces

### Common State Space Components

1. **Network Metrics**:
   - RTT per path (current + historical)
   - Throughput/bandwidth measurements
   - Packet loss rates (distinguish congestion vs random)
   - Congestion window (CWND) sizes
   - Queue lengths/delays

2. **Path Characteristics**:
   - Path availability status
   - Path quality metrics (jitter, error rate)
   - Historical performance (exponential moving average)

3. **Application Context**:
   - Stream priorities
   - Data buffer states
   - Transmission deadlines

### Common Action Space Components

1. **Scheduling Actions**:
   - Path selection decisions (which path for next packet)
   - Stream-to-path assignment
   - Data split ratios across paths

2. **Congestion Control Actions**:
   - CWND adjustment values
   - Rate allocation decisions
   - Multiplicative decrease factors

3. **Prioritization Actions**:
   - Stream priority weights
   - Resource allocation decisions

### Common Reward Functions

1. **Throughput Maximization**:
   - Total bytes delivered
   - Goodput measurements
   - Completion rates

2. **Latency Minimization**:
   - End-to-end delays
   - RTT reductions
   - Queueing delays

3. **Fairness & Stability**:
   - Jain's fairness index
   - Path utilization balance
   - Penalty for packet loss

---

## Scheduler Algorithms

### Non-Learning Schedulers (Baselines)

1. **Round Robin**: Simple cyclic distribution
2. **Min-RTT**: Path with lowest RTT
3. **BLEST**: Block-based scheduling, minimizes HoL blocking
4. **ECF**: Earliest Completion First
5. **Weighted**: Static/dynamic weights

### Learning-Based Schedulers

1. **FQ-SAT**: Fuzzy Q-learning adaptive scheduler
2. **M-Peekaboo**: Learning-based for MPQUIC
3. **Q-ReLeS**: Q-learning based scheduler

**Finding from MPQUIC Evaluation Paper**:
> "As conditions worsen, [learning-based schedulers'] advantages decrease"

**Our Solution**: LSTM predictor for proactive adaptation

---

## Congestion Control Methods

### Traditional Algorithms

- **CUBIC**: Default in many Linux systems
- **BBR**: Bandwidth-based, RTT-aware
- **Reno/NewReno**: Classic AIMD-based
- **Vegas**: Delay-based

### Multipath-Specific

- **LIA**: Linked Increases Algorithm (baseline)
- **OLIA**: Opportunistic LIA (improved)
- **CC-OLIA**: Enhanced with PLC and CSS ⭐

### ML-Enhanced

- **SmartCC**: Neural network-based for MPTCP
- **DeepCC**: Deep RL for congestion control
- **D-OLIA**: Loss classification for MPTCP

---

## Mobility Models for Simulation

### 2D Models

- Random Waypoint
- Random Walk
- Manhattan Grid

### 3D Models (Critical for UAV/Aerial)

- **Random Waypoint 3D** ⭐
- **Reference Point Group Mobility 3D** ⭐
- **Gauss-Markov 3D** ⭐

**Action Items**:
- [ ] Implement 3D mobility models in ns-3
- [ ] Test MP-QUIC in UAV scenarios
- [ ] Validate learning scheduler performance in dynamic 3D environments

---

## Simulation Tools & Testbeds

### Tools

1. **NS-3**: Network Simulator 3 (most common)
2. **MININET**: SDN/emulation testbed (used by CC-OLIA)
3. **OMNeT++**: Alternative simulator
4. **MATLAB**: For algorithm development

### Current Project Setup

**Existing**: `/home/ross/hafid/quic27/`
- Multi-ISP QUIC network simulator
- Docker-based with ns-3
- Two ISP paths: ISP0 and ISP1

**Action Items**:
- [ ] Extend simulator to support MP-QUIC
- [ ] Add 3D mobility models
- [ ] Integrate LSTM predictor
- [ ] Implement RL agent (DQN/PPO)

---

## Performance Metrics Summary

### Throughput Improvements

| Paper | Improvement | Conditions |
|-------|-------------|------------|
| CC-OLIA | 34.7-45.7% | vs OLIA |
| FQ-SAT | 3.2-20.4% | Download time |
| MPR-QUIC | ~100% | Video streaming |
| General MPQUIC | 10-30% | vs single-path |

### Latency Reductions

| Paper | Improvement | Metric |
|-------|-------------|--------|
| MPQUIC Evaluation | 17% | Packet loss rate |
| HTTP/3 Prioritization | 62% | Communication time |
| QUIC for AMQP | 62% | Latency |

### Fairness Metrics

- **Jain's Fairness Index**: Target >0.9
- **Path Utilization Balance**: Avoid starvation
- **Stability**: Minimize variance over time

---

## Research Gaps Identified

### 1. Predictive vs Reactive Approaches ⭐

**Current State**: All existing MP-QUIC schedulers (FQ-SAT, Q-ReLeS) are **reactive**

**Gap**: No **predictive** approaches using forecasting

**Our Solution**: **LSTM predictor** component
- Forecast RTT and packet loss 5-10 seconds ahead
- Enable proactive path switching
- Anticipate congestion events

---

### 2. Advanced RL Algorithms

**Current State**: FQ-SAT uses **Q-learning** (basic RL)

**Gap**: No **modern deep RL** (DQN, PPO, A3C)

**Our Solution**: **DQN/PPO** for:
- Better handling of complex state spaces
- Improved generalization
- More sophisticated policies

---

### 3. Hybrid Multi-Component Approaches

**Current State**: Single technique approaches

**Gap**: No comprehensive hybrid systems

**Our Solution**: **Four-component architecture**:
1. LSTM predictor (forecasting)
2. RL agent (DQN/PPO optimization)
3. MAB scheduler (fast adaptation)
4. QoS router (application awareness)

---

### 4. Dynamic Environment Performance

**Finding from MPQUIC Evaluation**:
> "As conditions worsen, [learning-based schedulers'] advantages decrease"

**Gap**: RL performs poorly in dynamic environments

**Our Solution**: **Proactive adaptation** via LSTM prediction

---

## Implementation Roadmap

### Phase 1: Literature Review & Baselines (Weeks 1-4)

- [ ] Read and analyze FQ-SAT paper (detailed)
- [ ] Read CC-OLIA paper (detailed)
- [ ] Read MPQUIC Evaluation paper (detailed)
- [ ] Extract state/action spaces
- [ ] Document baseline algorithms

### Phase 2: Baseline Implementation (Weeks 5-8)

- [ ] Implement minRTT scheduler
- [ ] Implement BLEST scheduler
- [ ] Implement ECF scheduler
- [ ] Set up evaluation framework
- [ ] Reproduce results (if possible)

### Phase 3: Data Collection (Weeks 9-12)

- [ ] Deploy simulator with baseline schedulers
- [ ] Collect 24-48 hours of training data
- [ ] Generate synthetic data for edge cases
- [ ] Clean and preprocess data

### Phase 4: LSTM Predictor (Weeks 13-16)

- [ ] Design LSTM architecture for RTT prediction
- [ ] Design LSTM architecture for loss prediction
- [ ] Train models on collected data
- [ ] Integrate into MP-QUIC framework
- [ ] Validate prediction accuracy

### Phase 5: RL Agent (Weeks 17-24)

- [ ] Replace Q-learning with DQN
- [ ] Implement PPO for policy optimization
- [ ] Design multi-objective reward function
- [ ] Train in simulation
- [ ] Validate against baselines

### Phase 6: MAB Scheduler (Weeks 25-28)

- [ ] Implement UCB algorithm
- [ ] Implement Thompson Sampling
- [ ] Integrate with RL agent
- [ ] Test adaptation speed

### Phase 7: QoS Router (Weeks 29-32)

- [ ] Classify traffic types (interactive, streaming, bulk)
- [ ] Implement application-aware routing
- [ ] Integrate with scheduler
- [ ] Test QoS improvements

### Phase 8: Integration & Evaluation (Weeks 33-36)

- [ ] Integrate all four components
- [ ] Comprehensive evaluation
- [ ] 3D mobility testing
- [ ] Performance analysis
- [ ] Write paper/report

---

## Documentation Files

### Complete Analysis

- **`docs/ALL-PAPERS-COMPLETE-ANALYSIS.md`** (204KB, 3,667 lines)
  - Complete extraction of all 93 papers
  - Titles, authors, abstracts, keywords
  - Performance metrics and ML techniques

### Executive Summary

- **`docs/AI_DRIVEN_MPQUIC_SUMMARY.md`**
  - Executive summary of key findings
  - State/action/reward space patterns
  - Implementation recommendations

### Previous Analyses

- **`docs/PAPER-CLEANUP-SUMMARY.md`** - Organization summary
- **`docs/NETWORKING-PAPERS-DETAILED.md`** - 30 papers detailed
- **`docs/PAPER-ANALYSIS-MP-QUIC-NETWORKING.md`** - 73 papers catalogued
- **`docs/PAPER-REVIEWS-COMPREHENSIVE.md`** - 9 detailed reviews
- **`docs/PAPER-REVIEWS-COMPREHENSIVE-ID.md`** - Bahasa Indonesia translation

---

## Next Actions

### Immediate (This Week)

1. **Start Literature Review**:
   - [ ] Read FQ-SAT paper (extract state/action space)
   - [ ] Read CC-OLIA paper (study PLC mechanism)
   - [ ] Read MPQUIC Evaluation paper (document 3D mobility models)

2. **Prepare Simulator**:
   - [ ] Review current `/home/ross/hafid/quic27/` setup
   - [ ] Extend Docker compose for MP-QUIC
   - [ ] Add 3D mobility support

3. **Set Up Data Collection**:
   - [ ] Design data collection scripts
   - [ ] Plan 24-48 hour baseline data collection

---

## Key References

### Papers to Read First

1. `FQ-SAT__A_fuzzy_Q-learning_based_MPQUIC_scheduler_for_....pdf`
2. `A_dynamic_congestion_control_algorithm_for_multipath_QUIC_....pdf`
3. `Evaluating_MPQUIC_schedulers_in_dynamic_wireless_....pdf`
4. `Fine-grained_HTTP_3_Prioritization_via_Reinforcement_Learning*.pdf`

### ML + Networking Papers

1. Graph RL for SDN Routing
2. DRLAR: Deep RL Adaptive Routing
3. Data Augmentation for Traffic Prediction
4. ML-based Distributed Congestion Control

---

## Conclusion

This comprehensive analysis of 93 papers provides a solid foundation for the AI-driven MP-QUIC project. The key research gaps identified (predictive approaches, advanced RL, hybrid systems) align perfectly with our proposed four-component architecture:

1. **LSTM Predictor** - Addresses the reactive vs predictive gap
2. **DQN/PPO Agent** - Advances beyond basic Q-learning
3. **MAB Scheduler** - Provides fast adaptation
4. **QoS Router** - Enables application-aware routing

The analysis reveals significant room for innovation, particularly in dynamic environments where existing learning schedulers degrade in performance. Our proactive, predictive approach using LSTM forecasting directly addresses this critical gap.

---

**Analysis Completed**: 2026-01-17
**Status**: ✅ Complete
**Next Phase**: Implementation - Phase 1 (Literature Review & Baselines)
