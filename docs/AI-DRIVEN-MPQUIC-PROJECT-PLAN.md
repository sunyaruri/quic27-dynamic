# AI-Driven MP-QUIC Project Plan
## Complete Implementation Roadmap

**Project Start Date:** 2026-01-17
**Project Duration:** 36 weeks (9 months)
**Status:** Planning Phase
**Version:** 1.0

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Project Overview](#project-overview)
3. [Technical Architecture](#technical-architecture)
4. [Implementation Phases](#implementation-phases)
5. [Detailed Timeline](#detailed-timeline)
6. [Resource Requirements](#resource-requirements)
7. [Risk Management](#risk-management)
8. [Testing & Validation](#testing--validation)
9. [Success Criteria](#success-criteria)
10. [Deliverables](#deliverables)

---

## Executive Summary

### Project Vision

Develop an **AI-driven Multi-Path QUIC (MP-QUIC) connection management system** that uses deep learning and machine learning to proactively optimize network path selection in real-time. The system will maintain high performance even in highly dynamic network environments where existing learning-based schedulers fail.

### Key Innovation

Transform **reactive scheduling** (current state-of-the-art) into **proactive, predictive optimization** through a hybrid four-component architecture:

1. **LSTM Predictor** - Forecast network conditions 5-10 seconds ahead
2. **Deep RL Agent** - Optimize decisions using DQN/PPO
3. **MAB Scheduler** - Fast adaptation using UCB
4. **QoS Router** - Application-aware resource allocation

### Expected Impact

- **20-30% performance improvement** over FQ-SAT in dynamic conditions
- **40-60% improvement** over baseline schedulers (minRTT, BLEST)
- Maintain **Jain's fairness index > 0.9** across all scenarios
- Enable **proactive path switching** before degradation occurs

---

## Project Overview

### Problem Statement

**Current Limitations (from 93 papers analyzed):**

1. **Reactive Approaches**: All existing MP-QUIC schedulers (FQ-SAT, Q-ReLeS, Peekaboo) only respond to network degradation AFTER it occurs
2. **Basic RL**: FQ-SAT uses tabular Q-learning which doesn't scale or generalize
3. **Dynamic Failure**: "As conditions worsen, learning-based schedulers' advantages decrease" (Evaluating MPQUIC paper)
4. **Single-Component**: Each approach uses only one technique (RL only, fuzzy only, etc.)

### Solution Approach

**Four-Component Hybrid Architecture:**

```
Application Layer (Video/Bulk/Interactive)
         ↓
    QoS Router (Application-aware routing)
         ↓
    MAB Scheduler (Fast adaptation)
         ↓
    RL Agent DQN/PPO (Long-term optimization)
         ↓
    LSTM Predictor (Forecasting)
         ↓
Multi-Path Network (WiFi + Cellular + ...)
```

### Research Foundation

- **93 papers** analyzed across MP-QUIC, QUIC protocol, ML-networking, IoT/edge, and general networking
- **4 critical papers** identified as primary references
- **3 research gaps** directly addressed by this architecture

---

## Technical Architecture

### System Components

#### Component 1: LSTM Predictor
- **Purpose**: Forecast RTT and packet loss 5-10 seconds ahead
- **Input**: 60-100 historical samples of RTT, loss, throughput per path (10Hz sampling)
- **Output**: 10-step ahead predictions for RTT and loss probability
- **Architecture**: 2-layer LSTM (128→64 units) with dense layers (32→16)
- **Training**: 24-48 hours of baseline data, Adam optimizer, MSE + BCE loss

#### Component 2: RL Agent (DQN/PPO)
- **Purpose**: Optimize path selection decisions using deep reinforcement learning
- **State Space**: ~50-100 dimensions (current metrics + LSTM predictions + historical trends)
- **Action Space**: Discrete path selection (N_paths choices)
- **Reward Function**: Multi-objective (throughput, latency, fairness, stability)
- **Architecture**: DQN (256→128 hidden layers) with experience replay and target network
- **Training**: 100K-1M episodes in simulation, online fine-tuning

#### Component 3: MAB Scheduler (UCB)
- **Purpose**: Provide fast adaptation to sudden network changes
- **Algorithm**: Upper Confidence Bound with exploration constant c=1.5
- **Integration**: Hybrid with RL (α=0.7 RL weight, adaptive during changes)
- **Decision**: Combined scores from RL policy + MAB exploration

#### Component 4: QoS Router
- **Purpose**: Enable application-aware routing decisions
- **Classification**: Video, bulk, interactive traffic
- **Mechanism**: Adjust reward weights based on application type
- **Scheduling**: Deadline-aware for time-sensitive traffic

### Technology Stack

**Core Technologies:**
- **Language**: Python 3.10+, Go (for QUIC implementation)
- **QUIC Library**: quic-go (compatible with existing testbed)
- **ML Framework**: PyTorch 2.0+
- **Simulation**: ns-3 Network Simulator
- **Containerization**: Docker, Docker Compose

**ML/DL Libraries:**
- PyTorch (LSTM, DQN, PPO)
- NumPy, Pandas (data processing)
- Scikit-learn (baseline algorithms)
- TensorBoard (training visualization)

**Development Tools:**
- Git (version control)
- VS Code / PyCharm (IDE)
- pytest (testing)
- Black, Flake8 (code quality)

---

## Implementation Phases

### Phase 1: Literature Review & Baselines (Weeks 1-4)

**Objectives:**
- Deep understanding of critical papers
- Specification of all technical components
- Baseline algorithm requirements

**Tasks:**

**Week 1: Critical Paper Analysis**
- [ ] Read FQ-SAT paper: Extract state/action space, fuzzy logic details
- [ ] Document FQ-SAT performance results and experimental setup
- [ ] Identify key differences from our approach

**Week 2: CC-OLIA & Mobility Models**
- [ ] Read CC-OLIA paper: Study PLC and CSS algorithms
- [ ] Understand packet loss classification mechanism
- [ ] Read Evaluating MPQUIC paper: Document 3D mobility models
- [ ] Extract why learning schedulers fail in dynamic conditions

**Week 3: MPR-QUIC & Additional Papers**
- [ ] Read MPR-QUIC paper: Study deadline-aware scheduling
- [ ] Review ML-networking papers (Graph RL, DRL routing)
- [ ] Extract best practices for reward function design

**Week 4: Specification & Planning**
- [ ] Finalize state space specification (all features)
- [ ] Finalize action space and reward function
- [ ] Document baseline scheduler requirements
- [ ] Create detailed technical specifications

**Deliverables:**
- [x] Complete paper analysis (already done)
- [ ] Technical specification document
- [ ] State/action/reward space formalization
- [ ] Baseline algorithm requirements doc

**Success Criteria:**
- All 4 critical papers thoroughly understood
- Clear specification of all components
- Baseline requirements documented
- Ready to begin implementation

---

### Phase 2: Baseline Implementation (Weeks 5-8)

**Objectives:**
- Implement baseline schedulers for comparison
- Extend existing testbed for MP-QUIC
- Set up metrics collection framework

**Tasks:**

**Week 5: Testbed Setup**
- [ ] Review existing `/home/ross/hafid/quic27/` testbed
- [ ] Extend Docker compose for MP-QUIC support
- [ ] Add multi-path network configuration
- [ ] Verify dual-path connectivity (ISP0 + ISP1)

**Week 6: Baseline Scheduler - minRTT**
- [ ] Implement minRTT scheduler in Go
- [ ] Integration with quic-go library
- [ ] Add metrics collection hooks
- [ ] Test basic functionality

**Week 7: Baseline Schedulers - BLEST & ECF**
- [ ] Implement BLEST (block-based scheduling)
- [ ] Implement ECF (earliest completion first)
- [ ] Add Round Robin for comparison
- [ ] Create scheduler interface/plug-in system

**Week 8: Metrics Framework**
- [ ] Implement metrics collection (RTT, loss, throughput, CWND)
- [ ] Add 10Hz sampling capability
- [ ] Create data logging to files/database
- [ ] Implement Jain's fairness index calculation
- [ ] Validate baselines reproduce FQ-SAT results

**Deliverables:**
- [ ] Extended testbed with MP-QUIC support
- [ ] 4 baseline schedulers (minRTT, BLEST, ECF, Round Robin)
- [ ] Metrics collection framework
- [ ] Validation report comparing to FQ-SAT

**Success Criteria:**
- All baselines implemented and functional
- Metrics collected at 10Hz
- Baseline results within 10% of FQ-SAT paper
- Testbed ready for data collection

---

### Phase 3: Data Collection (Weeks 9-12)

**Objectives:**
- Collect comprehensive training data
- Label data with packet loss classification
- Generate synthetic edge cases

**Tasks:**

**Week 9: Initial Data Collection**
- [ ] Deploy minRTT scheduler in testbed
- [ ] Run 24-hour data collection session
- [ ] Monitor data quality and completeness
- [ ] Verify all metrics captured correctly

**Week 10: Extended Collection & Labeling**
- [ ] Run BLEST scheduler for 24 hours
- [ ] Run ECF scheduler for 24 hours
- [ ] Implement CC-OLIA's PLC for labeling
- [ ] Label all data with congestion vs random loss

**Week 11: 3D Mobility Scenarios**
- [ ] Implement 2D mobility (Random Waypoint)
- [ ] Collect data under mobile conditions
- [ ] Test different speeds (2-4 m/s)
- [ ] Validate data captures dynamic conditions

**Week 12: Data Processing**
- [ ] Clean and preprocess all data
- [ ] Handle missing values and outliers
- [ ] Normalize features (RTT, loss, throughput)
- [ ] Create train/validation/test splits (70/15/15)
- [ ] Generate synthetic edge cases (handover, link failure)

**Deliverables:**
- [ ] 48-72 hours of labeled training data
- [ ] Preprocessed dataset ready for LSTM training
- [ ] Data quality report
- [ ] Synthetic edge case scenarios

**Success Criteria:**
- Minimum 48 hours of diverse data
- All data properly labeled
- Data covers static and dynamic conditions
- Train/val/test splits created

---

### Phase 4: LSTM Predictor (Weeks 13-16)

**Objectives:**
- Implement and train LSTM predictor
- Validate prediction accuracy
- Integrate into testbed

**Tasks:**

**Week 13: LSTM Implementation**
- [ ] Set up PyTorch project structure
- [ ] Implement LSTM architecture (2 layers, 128→64)
- [ ] Create data loader for time series
- [ ] Implement training loop with early stopping

**Week 14: Training & Tuning**
- [ ] Train initial model on collected data
- [ ] Tune hyperparameters (seq length, hidden dim, learning rate)
- [ ] Implement cross-validation
- [ ] Analyze prediction errors

**Week 15: Validation & Testing**
- [ ] Evaluate RTT prediction (target: MAE < 10ms)
- [ ] Evaluate loss classification (target: >85% accuracy)
- [ ] Test forecast horizon (useful 5-10s ahead)
- [ ] Create prediction visualizations

**Week 16: Integration**
- [ ] Export trained model to ONNX/TorchScript
- [ ] Implement real-time prediction interface
- [ ] Integrate into testbed (Go + Python bridge)
- [ ] Test proactive path switching based on predictions
- [ ] Validate end-to-end latency < 10ms

**Deliverables:**
- [ ] Trained LSTM model with >85% accuracy
- [ ] Model evaluation report
- [ ] Integrated prediction service
- [ ] Proactive switching validation

**Success Criteria:**
- RTT MAE < 10ms (preferably < 5ms)
- Loss classification accuracy > 85%
- Forecast horizon 5-10 seconds useful
- Inference time < 10ms
- Proactive switching shows improvement

---

### Phase 5: RL Agent (Weeks 17-24)

**Objectives:**
- Implement DQN agent for path selection
- Train in simulation environment
- Validate against baselines and FQ-SAT

**Tasks:**

**Week 17: Environment Setup**
- [ ] Create Gym environment for MP-QUIC
- [ ] Implement state construction (current + predicted metrics)
- [ ] Implement action space (discrete path selection)
- [ ] Implement reward function (multi-objective)

**Week 18: DQN Implementation**
- [ ] Implement DQN architecture (256→128)
- [ ] Implement experience replay buffer (100K)
- [ ] Implement target network
- [ ] Implement ε-greedy exploration

**Week 19: Training Infrastructure**
- [ ] Set up training loop with proper logging
- [ ] Implement TensorBoard visualization
- [ ] Create checkpoint saving/resuming
- [ ] Implement evaluation callback

**Week 20: Initial Training**
- [ ] Train DQN on static scenarios
- [ ] Monitor convergence (target: <100K episodes)
- [ ] Analyze learning curves
- [ ] Debug any training issues

**Week 21: Dynamic Environment Training**
- [ ] Train on 2D mobility scenarios
- [ ] Add LSTM predictions to state space
- [ ] Compare reactive vs proactive state spaces
- [ ] Measure improvement in dynamic conditions

**Week 22: Advanced Training**
- [ ] Implement prioritized experience replay (optional)
- [ ] Implement double DQN (optional)
- [ ] Train on diverse scenarios
- [ ] Validate generalization

**Week 23: Validation vs Baselines**
- [ ] Evaluate vs minRTT (target: +20% throughput, -15% latency)
- [ ] Evaluate vs BLEST (target: +15% throughput, -10% latency)
- [ ] Evaluate vs FQ-SAT (target: +10% throughput in dynamic)
- [ ] Create comparison report

**Week 24: PPO Implementation (Optional)**
- [ ] Implement PPO actor-critic
- [ ] Train PPO for comparison
- [ ] Compare DQN vs PPO performance
- [ ] Select best agent for integration

**Deliverables:**
- [ ] Trained DQN agent (and optionally PPO)
- [ ] Training logs and TensorBoard data
- [ ] Validation report vs baselines
- [ ] Selected agent for integration

**Success Criteria:**
- DQN converges in <100K episodes
- 15-25% better than Q-learning (theoretical)
- Beats minRTT by +20% throughput, -15% latency
- Beats FQ-SAT by +10% in dynamic conditions
- Maintains fairness (Jain's index > 0.9)

---

### Phase 6: MAB Scheduler (Weeks 25-28)

**Objectives:**
- Implement UCB scheduler
- Integrate with RL agent
- Validate hybrid approach

**Tasks:**

**Week 25: UCB Implementation**
- [ ] Implement UCB algorithm (c=1.5)
- [ ] Create statistics tracking (counts, rewards)
- [ ] Implement UCB path selection
- [ ] Add unit tests

**Week 26: Thompson Sampling (Optional)**
- [ ] Implement Thompson Sampling
- [ ] Use Beta prior for Bernoulli rewards
- [ ] Compare UCB vs Thompson Sampling
- [ ] Select better performing algorithm

**Week 27: RL-MAB Integration**
- [ ] Implement hybrid scheduler (α=0.7 RL weight)
- [ ] Add sudden change detection
- [ ] Implement adaptive weight adjustment
- [ ] Test integration with LSTM predictions

**Week 28: Validation**
- [ ] Measure adaptation speed (target: <100 episodes)
- [ ] Test on sudden change scenarios (handover, link failure)
- [ ] Compare hybrid vs pure RL
- [ ] Validate improvement in dynamic conditions
- [ ] Measure computational overhead (<1% CPU)

**Deliverables:**
- [ ] UCB scheduler implementation
- [ ] Hybrid RL-MAB scheduler
- [ ] Validation report
- [ ] Performance comparison (hybrid vs pure RL)

**Success Criteria:**
- UCB converges quickly (<100 selections)
- Hybrid improves over pure RL in sudden changes
- Adaptation speed < 100 episodes
- Computational overhead < 1% CPU
- Maintains fairness

---

### Phase 7: QoS Router (Weeks 29-32)

**Objectives:**
- Implement traffic classification
- Add deadline-aware scheduling
- Integrate with hybrid scheduler

**Tasks:**

**Week 29: Traffic Classification**
- [ ] Implement traffic classifier (video/bulk/interactive)
- [ ] Add packet size and inter-arrival analysis
- [ ] Create classification heuristics
- [ ] Test classification accuracy (>90% target)

**Week 30: Application-Aware Rewards**
- [ ] Implement QoS-aware reward function
- [ ] Add weight adjustment per application type
- [ ] Test different weight configurations
- [ ] Validate reward function behavior

**Week 31: Deadline-Aware Scheduling**
- [ ] Implement deadline-aware path selection
- [ ] Add urgency detection (urgent/moderate/normal)
- [ ] Integrate LSTM predictions for deadline scheduling
- [ ] Test on video streaming scenarios

**Week 32: Full Integration**
- [ ] Integrate all 4 components
- [ ] Test end-to-end pipeline
- [ ] Validate QoS improvements (target: 20-30% for deadline traffic)
- [ ] Measure overhead for bulk traffic
- [ ] Create integration report

**Deliverables:**
- [ ] Traffic classifier (>90% accuracy)
- [ ] QoS-aware reward function
- [ ] Deadline-aware scheduler
- [ ] Fully integrated 4-component system
- [ ] Integration validation report

**Success Criteria:**
- Classification accuracy > 90%
- 20-30% improvement for deadline-sensitive traffic
- Minimal overhead for bulk traffic (<5%)
- All components work together seamlessly

---

### Phase 8: Integration & Evaluation (Weeks 33-36)

**Objectives:**
- Comprehensive evaluation of complete system
- Testing under 3D mobility models
- Performance analysis and reporting

**Tasks:**

**Week 33: 3D Mobility Implementation**
- [ ] Implement Random Waypoint 3D (100×100×100m, 2-4 m/s)
- [ ] Implement RPGM 3D (UAV swarm scenario)
- [ ] Implement Gauss-Markov 3D (α=0.5-0.9)
- [ ] Test mobility models individually

**Week 34: Comprehensive Testing**
- [ ] Test under stable conditions (low dynamicity)
- [ ] Test under high dynamicity (Gauss-Markov 3D)
- [ ] Test UAV swarm scenario (RPGM 3D)
- [ ] Test mixed applications (video + bulk + interactive)
- [ ] Collect all performance metrics

**Week 35: Analysis & Reporting**
- [ ] Analyze throughput improvements (target: +20-30% dynamic)
- [ ] Analyze latency reductions (target: -15-25% dynamic)
- [ ] Analyze packet loss reduction (target: -10-20%)
- [ ] Analyze fairness (Jain's index > 0.9)
- [ ] Analyze stability (variance over time)
- [ ] Measure computational overhead
- [ ] Create performance comparison tables

**Week 36: Final Documentation**
- [ ] Write technical paper/report
- [ ] Create user documentation
- [ ] Create developer documentation
- [ ] Package code and models
- [ ] Prepare presentation
- [ ] Final project review

**Deliverables:**
- [ ] Complete test results on all scenarios
- [ ] Performance analysis report
- [ ] Technical paper (8-10 pages)
- [ ] User documentation
- [ ] Developer documentation
- [ ] Source code with documentation
- [ ] Trained models
- [ ] Final presentation

**Success Criteria:**
- All evaluation scenarios completed
- Meets or exceeds all performance targets
- Fairness maintained (Jain's > 0.9)
- Computational overhead acceptable (<5% CPU)
- Complete documentation package

---

## Detailed Timeline

### Gantt Chart Overview

```
Phase 1: Literature Review         ████████ (Weeks 1-4)
Phase 2: Baseline Implementation   ████████ (Weeks 5-8)
Phase 3: Data Collection           ████████ (Weeks 9-12)
Phase 4: LSTM Predictor            ████████ (Weeks 13-16)
Phase 5: RL Agent                  ████████████████ (Weeks 17-24)
Phase 6: MAB Scheduler             ████████ (Weeks 25-28)
Phase 7: QoS Router                ████████ (Weeks 29-32)
Phase 8: Integration & Evaluation  ████████ (Weeks 33-36)
```

### Key Milestones

| Milestone | Week | Deliverable | Criteria |
|-----------|------|-------------|----------|
| M1: Paper Analysis Complete | 4 | Technical specs | All 4 papers analyzed |
| M2: Baselines Ready | 8 | Testbed + baselines | All baselines functional |
| M3: Data Collected | 12 | Training dataset | 48+ hours labeled |
| M4: LSTM Trained | 16 | Predictor model | <10ms MAE, >85% accuracy |
| M5: RL Agent Trained | 24 | DQN/PPO model | Beats baselines |
| M6: MAB Integrated | 28 | Hybrid scheduler | Fast adaptation |
| M7: QoS Integrated | 32 | Full system | All 4 components working |
| M8: Project Complete | 36 | Final package | All deliverables |

---

## Resource Requirements

### Hardware Requirements

**Development Machine:**
- CPU: 8+ cores (16+ recommended for RL training)
- RAM: 32GB+ (64GB recommended)
- Storage: 500GB SSD (1TB recommended for datasets)
- GPU: NVIDIA RTX 3060+ (optional, for faster training)

**Testbed Hardware:**
- 3+ Docker-capable machines or
- Single powerful machine (16+ cores, 32GB+ RAM)
- Network interfaces: 2+ per container (multi-path)

### Software Requirements

**Core Software:**
- Ubuntu 22.04 LTS or compatible
- Docker 24.0+, Docker Compose v2
- Python 3.10+
- Go 1.21+
- ns-3 (latest stable)
- PyTorch 2.0+

**Python Packages:**
```
torch==2.0.0+
numpy==1.24.0+
pandas==2.0.0+
scikit-learn==1.3.0+
matplotlib==3.7.0+
tensorboard==2.13.0+
gymnasium==0.29.0+
pytest==7.4.0+
black==23.0.0+
flake8==6.0.0+
```

**Go Packages:**
```
quic-go (latest)
gopacket
prometheus/client_golang
```

### Human Resources

**Core Team (Recommended):**
- **1 Principal Investigator** (10 hours/week)
  - Architecture decisions
  - Paper writing
  - Technical guidance

- **1 ML Engineer** (20 hours/week)
  - LSTM implementation
  - RL agent development
  - Model training

- **1 Network Engineer** (15 hours/week)
  - Testbed setup
  - QUIC integration
  - Baseline implementation

- **1 Research Assistant** (15 hours/week)
  - Literature review
  - Data collection
  - Testing and validation

**Total:** ~60 hours/week combined effort

---

## Risk Management

### Risk Assessment Matrix

| Risk | Probability | Impact | Severity | Mitigation |
|------|-------------|--------|----------|------------|
| LSTM prediction errors too high | Medium | High | **HIGH** | Ensemble models, fallback mechanisms |
| RL training doesn't converge | Medium | Critical | **HIGH** | Use proven hyperparameters, try PPO |
| Insufficient training data | Low | High | MEDIUM | Extend collection, synthetic data |
| Computational overhead too high | Medium | Medium | MEDIUM | Model optimization, hardware |
| Testbed instability | Medium | High | **HIGH** | Thorough testing, fallback options |
| Integration complexity | High | Medium | **HIGH** | Modular design, incremental integration |
| Overfitting to scenarios | Medium | Medium | MEDIUM | Diverse training, regularization |
| Time overruns | Medium | Medium | MEDIUM | Buffer time, prioritize features |

### Risk Mitigation Strategies

#### Risk 1: LSTM Prediction Errors Too High
**Probability:** Medium | **Impact:** High | **Severity:** HIGH

**Mitigation:**
- Use ensemble of 3 LSTM models
- Implement confidence threshold for predictions
- Fall back to reactive RL if confidence < threshold
- Collect more diverse training data
- Try alternative architectures (GRU, Transformer)

**Contingency:**
- If MAE > 15ms after tuning, use LSTM for trend only (not exact values)
- Combine with simpler time series models (ARIMA, EWMA)

#### Risk 2: RL Training Doesn't Converge
**Probability:** Medium | **Impact:** Critical | **Severity:** HIGH

**Mitigation:**
- Start with proven DQN hyperparameters from literature
- Use extensive logging to identify issues
- Implement curriculum learning (static → dynamic)
- Try PPO if DQN fails (more stable)

**Contingency:**
- Use FQ-SAT's fuzzy Q-learning as baseline
- Add RL as enhancement rather than replacement
- Simplify state space if needed

#### Risk 3: Insufficient Training Data
**Probability:** Low | **Impact:** High | **Severity:** MEDIUM

**Mitigation:**
- Collect minimum 48 hours as planned
- Generate synthetic edge cases
- Use data augmentation (noise, scaling)
- Pre-train on public datasets if available

**Contingency:**
- Use transfer learning from similar domains
- Implement online learning (continuous adaptation)

#### Risk 4: Computational Overhead Too High
**Probability:** Medium | **Impact:** Medium | **Severity:** MEDIUM

**Mitigation:**
- Model optimization (quantization, pruning)
- Batch predictions where possible
- Use hardware acceleration (GPU, inference engines)
- Profile and optimize hot paths

**Target:** <5% CPU, <100MB memory, <10ms inference time

**Contingency:**
- Reduce model complexity
- Run ML components on separate machine
- Use cloud-based inference

#### Risk 5: Testbed Instability
**Probability:** Medium | **Impact:** High | **Severity:** HIGH

**Mitigation:**
- Thorough testing of each component
- Implement health checks and auto-restart
- Use containerization for isolation
- Monitor system resources

**Contingency:**
- Fall back to simulation-only testing
- Use cloud-based testbed
- Simplify scenarios

#### Risk 6: Integration Complexity
**Probability:** High | **Impact:** Medium | **Severity:** HIGH

**Mitigation:**
- Modular design with clear interfaces
- Incremental integration (one component at a time)
- Comprehensive logging for debugging
- Unit tests for each component

**Contingency:**
- Phase out problematic components
- Simplify integration architecture
- Extend timeline if needed

#### Risk 7: Overfitting to Training Scenarios
**Probability:** Medium | **Impact:** Medium | **Severity:** MEDIUM

**Mitigation:**
- Diverse training data (different mobilities, loads)
- Regularization (dropout, weight decay)
- Cross-validation
- Test on unseen scenarios

**Contingency:**
- Implement online fine-tuning
- Use ensemble methods
- Fall back to more general policies

#### Risk 8: Time Overruns
**Probability:** Medium | **Impact:** Medium | **Severity:** MEDIUM

**Mitigation:**
- Build in buffer time (10-15%)
- Prioritize critical features
- Track progress weekly
- Cut non-essential features if needed

**Contingency:**
- Extend timeline by 4-6 weeks
- Reduce scope to core components
- Phase delivery (core features first)

---

## Testing & Validation

### Testing Strategy

#### Unit Testing
- **LSTM Predictor**: Test prediction accuracy on known patterns
- **RL Agent**: Test action selection in controlled states
- **MAB Scheduler**: Test UCB calculations and convergence
- **QoS Router**: Test classification and weight adjustment

#### Integration Testing
- **Component pairs**: Test LSTM→RL, MAB→RL, QoS→all
- **Full pipeline**: Test end-to-end data flow
- **Error handling**: Test failure modes and recovery

#### System Testing
- **Static scenarios**: Low dynamicity, stable paths
- **2D mobility**: Random Waypoint, various speeds
- **3D mobility**: All three models (RW3D, RPGM3D, GM3D)
- **Mixed traffic**: Video + bulk + interactive
- **Edge cases**: Handover, link failure, congestion

#### Performance Testing
- **Throughput**: Aggregate and per-flow
- **Latency**: p50, p95, p99 percentiles
- **Packet loss**: Overall and per-path
- **Fairness**: Jain's index per scenario
- **Stability**: Variance over time
- **Overhead**: CPU, memory, inference time

### Validation Scenarios

#### Scenario 1: Stable Conditions (Baseline)
- **Setup**: 2 paths, stable RTT (50±5ms), low loss (0.1%)
- **Duration**: 10 minutes
- **Traffic**: Bulk transfer
- **Target**: +30-50% vs minRTT, -20-40% latency

#### Scenario 2: 2D Mobility
- **Setup**: Random Waypoint, 2-4 m/s, 100×100m
- **Duration**: 20 minutes
- **Traffic**: Video streaming
- **Target**: +25-35% vs minRTT, -25-35% latency

#### Scenario 3: 3D High Dynamicity
- **Setup**: Gauss-Markov 3D, α=0.7, 100×100×100m
- **Duration**: 20 minutes
- **Traffic**: Mixed (video + bulk)
- **Target**: +40-60% vs minRTT, maintain fairness

#### Scenario 4: UAV Swarm
- **Setup**: RPGM 3D, group radius 30m, 5-10 nodes
- **Duration**: 30 minutes
- **Traffic**: Interactive + bulk
- **Target**: +35-50% vs minRTT, low latency

#### Scenario 5: Sudden Changes
- **Setup**: Handover simulation, link failure
- **Duration**: 5 minutes each
- **Traffic**: Interactive
- **Target**: Fast recovery (<2s), minimal packet loss

#### Scenario 6: Deadline-Aware
- **Setup**: Video with deadlines, concurrent bulk
- **Duration**: 15 minutes
- **Traffic**: Prioritized video + bulk
- **Target**: 20-30% improvement for video, minimal bulk impact

---

## Success Criteria

### Quantitative Metrics

#### Performance Targets

| Metric | vs minRTT | vs BLEST | vs FQ-SAT |
|--------|-----------|----------|-----------|
| **Stable Throughput** | +30-50% | +25-40% | +10-15% |
| **Stable Latency** | -20-40% | -15-30% | -15-25% |
| **Dynamic Throughput** | +40-60% | +35-50% | +20-30% |
| **Dynamic Latency** | -30-50% | -25-40% | -20-30% |
| **Packet Loss** | -15-25% | -15-20% | -10-20% |

#### Quality Metrics

| Metric | Target | Importance |
|--------|--------|------------|
| **Jain's Fairness Index** | > 0.9 | Critical |
| **RTT Prediction MAE** | < 10ms | Critical |
| **Loss Classification Accuracy** | > 85% | Critical |
| **CPU Overhead** | < 5% | Important |
| **Memory Overhead** | < 100MB | Important |
| **Inference Time** | < 10ms | Important |

### Qualitative Criteria

- [ ] All 4 components successfully integrated
- [ ] System maintains stability under all tested scenarios
- [ ] Code is well-documented and maintainable
- [ ] Results reproducible across multiple runs
- [ ] Technical paper accepted for publication (target venue)

---

## Deliverables

### Code Deliverables

**Week 8: Baseline Implementation**
- [ ] Extended testbed with MP-QUIC support
- [ ] 4 baseline schedulers (minRTT, BLEST, ECF, Round Robin)
- [ ] Metrics collection framework

**Week 16: LSTM Predictor**
- [ ] Trained LSTM model files
- [ ] Prediction service (Python + Go bridge)
- [ ] Training code and notebooks

**Week 24: RL Agent**
- [ ] Trained DQN/PPO models
- [ ] Gym environment for MP-QUIC
- [ ] Training infrastructure and logs

**Week 28: MAB Scheduler**
- [ ] UCB and Thompson Sampling implementations
- [ ] Hybrid scheduler with RL integration

**Week 32: QoS Router**
- [ ] Traffic classifier
- [ ] QoS-aware reward function
- [ ] Deadline-aware scheduler

**Week 36: Complete System**
- [ ] Fully integrated 4-component system
- [ ] Source code with documentation
- [ ] Installation and usage guides

### Documentation Deliverables

**Week 4: Literature Review**
- [x] Paper analysis summary (completed)
- [x] Implementation guide (completed)
- [ ] Technical specification document

**Week 12: Data Collection**
- [ ] Data quality report
- [ ] Dataset documentation

**Week 36: Final Documentation**
- [ ] Technical paper (8-10 pages, IEEE/ACM format)
- [ ] User manual (installation, configuration, usage)
- [ ] Developer guide (architecture, API, extending)
- [ ] Final project report (all phases, results, conclusions)

### Research Deliverables

**Week 36: Research Outputs**
- [ ] Technical paper (target: IEEE/ACM conference or journal)
- [ ] Presentation slides (20-30 slides)
- [ ] Research poster (for conferences)
- [ ] Open-source release (if applicable)

---

## Communication Plan

### Weekly Progress Reports

**Format:**
- Accomplishments this week
- Plans for next week
- Blockers/issues
- Metrics/progress

**Audience:** Project team, PI

### Bi-Weekly Technical Reviews

**Format:**
- Demo of working components
- Technical deep-dive
- Code review
- Architecture decisions

**Audience:** Technical team

### Milestone Presentations

**At each milestone (8 total):**
- Progress against plan
- Demo of deliverables
- Results and metrics
- Next phase plans

**Audience:** All stakeholders

---

## Quality Assurance

### Code Quality Standards

**Python Code:**
- Follow PEP 8 style guide
- Use Black formatter (line length 100)
- Pass Flake8 linting
- Type hints for all functions
- Docstrings for all modules/classes/functions
- Unit test coverage > 80%

**Go Code:**
- Follow effective Go guidelines
- Use gofmt formatter
- Pass golint linting
- Godoc comments for exported symbols
- Unit test coverage > 80%

### Documentation Standards

**Code Documentation:**
- README.md in each package
- API documentation (Godoc/Docstrings)
- Architecture diagrams (using Mermaid or similar)
- Inline comments for complex logic

**User Documentation:**
- Installation guide (step-by-step)
- Configuration reference
- Usage examples
- Troubleshooting guide

**Developer Documentation:**
- System architecture overview
- Component interaction diagrams
- Extension guide
- Contributing guidelines

---

## Post-Project Plan

### Future Enhancements

**Short-term (3-6 months after project):**
- Real-world deployment testing
- Additional network interfaces (3+ paths)
- Support for IPv6 multi-path
- Integration with 5G networks

**Long-term (6-12 months after project):**
- Federated learning across multiple deployments
- Advanced GNN-based routing
- Support for heterogeneous protocols (TCP + QUIC)
- Commercial deployment considerations

### Maintenance Plan

**Regular Maintenance:**
- Monthly model retraining with new data
- Quarterly performance evaluation
- Bug fixes and patches
- Dependency updates

**Support:**
- Issue tracking via GitHub/GitLab
- Community forum (if open source)
- Documentation updates
- Release notes for each version

---

## Appendix

### A. References

**Primary Papers:**
1. FQ-SAT: "A Fuzzy Q-learning-Based MPQUIC Scheduler" (2024)
2. CC-OLIA: "A dynamic congestion control algorithm for multipath QUIC" (2025)
3. Evaluating MPQUIC: "Evaluating MPQUIC schedulers in dynamic wireless networks" (2025)
4. MPR-QUIC: "Multi-path partially reliable transmission" (2024)

**ML Techniques:**
5. "Deep Reinforcement Learning for Routing" (various)
6. "LSTM for Time Series Prediction" (various)
7. "Multi-Armed Bandit in Networking" (various)

### B. Acronyms

- **MP-QUIC**: Multi-Path QUIC (Quick UDP Internet Connections)
- **LSTM**: Long Short-Term Memory (recurrent neural network)
- **RL**: Reinforcement Learning
- **DQN**: Deep Q-Network
- **PPO**: Proximal Policy Optimization
- **MAB**: Multi-Armed Bandit
- **UCB**: Upper Confidence Bound
- **QoS**: Quality of Service
- **RTT**: Round-Trip Time
- **CWND**: Congestion Window
- **PLC**: Packet Loss Classification
- **CSS**: Coupled Slow-Start

### C. Key Documents

**Project Documentation:**
1. This plan: `AI-DRIVEN-MPQUIC-PROJECT-PLAN.md`
2. Implementation guide: `AI-DRIVEN-MPQUIC-IMPLEMENTATION-GUIDE.md`
3. Paper analysis: `PAPER-ANALYSIS-FINAL-SUMMARY.md`
4. Technical specs: To be created (Week 4)

**External References:**
- QUIC RFC: https://datatracker.ietf.org/wg/quic/about/
- quic-go: https://github.com/quic-go/quic-go
- ns-3: https://www.nsnam.org/
- PyTorch: https://pytorch.org/

---

## Approval

**Project Plan Version:** 1.0
**Created:** 2026-01-17
**Last Updated:** 2026-01-17
**Status:** ✅ Ready for Execution

**Sign-off:**

- [ ] Principal Investigator: _________________ Date: ______
- [ ] ML Engineer: _________________ Date: ______
- [ ] Network Engineer: _________________ Date: ______
- [ ] Research Assistant: _________________ Date: ______

---

**End of Project Plan**

*This document will be updated throughout the project to reflect actual progress, changes, and lessons learned.*
