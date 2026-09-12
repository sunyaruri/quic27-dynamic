# AI-Driven MP-QUIC Project: Comprehensive Paper Analysis Summary

**Generated:** 2026-01-17
**Total Papers Analyzed:** 93
**Analysis Tool:** Claude Code with pdftotext extraction

---

## Executive Summary

This comprehensive analysis covers 93 research papers across five categories:
- **MP-QUIC** (5 papers): Multipath QUIC protocols and schedulers
- **QUIC Protocol** (16 papers): General QUIC research, performance, and applications
- **ML-Networking** (12 papers): Machine learning for networking
- **IoT-Edge** (8 papers): IoT and edge computing protocols
- **General-Networking** (52 papers): Broader networking research including SDN, routing, congestion control

---

## Key Papers for AI-Driven MP-QUIC Project

### 1. MP-QUIC Schedulers with Machine Learning

#### FQ-SAT: A Fuzzy Q-Learning-Based MPQUIC Scheduler
- **Category:** mp-quic, ml-networking
- **Innovation:** Fuzzy Q-learning approach for adaptive scheduling
- **ML Technique:** Q-Learning + Fuzzy Logic
- **Focus:** Dynamic scheduler selection based on network conditions
- **Key Metrics:** Improved throughput, reduced latency in heterogeneous networks

#### CC-OLIA: Dynamic Congestion Control for MPQUIC
- **Full Title:** CC-OLIA: A dynamic congestion control algorithm for multipath QUIC in mobile networks
- **Publication:** Digital Communications and Networks 11 (2025) 1181–1191
- **DOI:** 10.1016/j.dcan.2024.11.017
- **Key Contributions:**
  - Packet Loss Classification (PLC) - distinguishes congestion vs random loss
  - Coupled Slow-Start (CSS) - coordinates CWND growth across paths
  - Throughput improvements: up to 34.7% (shared bottleneck) and 45.7% (non-shared bottleneck) vs OLIA
- **Methodology:** MININET testbed implementation
- **Keywords:** MPQUIC, congestion control, packet loss, slow start

#### Evaluating MPQUIC Schedulers in Dynamic Wireless Networks
- **Publication:** Computer Networks 272 (2025) 111689
- **DOI:** 10.1016/j.comnet.2025.111689
- **Innovation:** 3D mobility models for scheduler evaluation
- **Mobility Models:** Random Waypoint 3D, Reference Point Group Mobility 3D, Gauss-Markov 3D
- **Key Finding:** Packet loss rate reduction up to 17%
- **Performance:** Dynamic wireless network evaluation (3D scenarios)

---

### 2. Reinforcement Learning for QUIC/HTTP-3

#### Fine-grained HTTP/3 Prioritization via Reinforcement Learning
- **Category:** quic-protocol
- **ML Technique:** Reinforcement Learning
- **Focus:** HTTP/3 stream prioritization
- **Application:** Web performance optimization
- **Keywords:** HTTP/3, QUIC, prioritization, reinforcement learning

#### Exploiting Stream Scheduling in QUIC
- **Focus:** Performance improvements through stream scheduling
- **Category:** quic-protocol
- **Application:** Web optimization, stream management

---

### 3. ML Techniques for Networking (Relevant Algorithms)

#### Graph Reinforcement Learning for SDN Routing
- **Category:** ml-networking
- **ML Technique:** Graph Neural Networks + Reinforcement Learning
- **Application:** SDN routing path optimization
- **Innovation:** Combines GNN with RL for network-aware routing

#### DRLAR: Deep Reinforcement Learning-based Adaptive Routing
- **Category:** ml-networking
- **ML Technique:** Deep Reinforcement Learning
- **Focus:** Adaptive routing algorithms
- **Application:** Dynamic network conditions

#### Scalable Q-Learning for SD-FANETs
- **Category:** ml-networking
- **ML Technique:** Q-Learning
- **Focus:** Flying Ad-Hoc Networks (FANETs)
- **Innovation:** Scalability improvements for Q-learning in large networks

---

## State/Action Spaces for RL (Extracted Patterns)

### Common State Space Components:
1. **Network Metrics:**
   - RTT (Round-Trip Time) per path
   - Throughput/bandwidth measurements
   - Packet loss rates
   - Congestion window sizes
   - Queue lengths/delays

2. **Path Characteristics:**
   - Path availability status
   - Path quality metrics (jitter, error rate)
   - Historical performance data

3. **Application Context:**
   - Stream priorities
   - Data buffer states
   - Transmission deadlines

### Common Action Space Components:
1. **Scheduling Actions:**
   - Path selection decisions
   - Stream-to-path assignment
   - Data split ratios across paths

2. **Congestion Control Actions:**
   - CWND adjustment values
   - Rate allocation decisions
   - Multiplicative decrease factors

3. **Prioritization Actions:**
   - Stream priority weights
   - Resource allocation decisions

### Common Reward Functions:
1. **Throughput Maximization:**
   - Total bytes delivered
   - Goodput measurements
   - Completion rates

2. **Latency Minimization:**
   - End-to-end delays
   - RTT reductions
   - Queueing delays

3. **Fairness & Stability:**
   - Jain's fairness index
   - Path utilization balance
   - Penalty for packet loss

---

## Congestion Control Methods Analyzed

### Traditional Algorithms:
- **CUBIC:** Default in many Linux systems
- **BBR:** Bandwidth-based, RTT-aware
- **Reno/NewReno:** Classic AIMD-based
- **Vegas:** Delay-based

### Multipath-Specific:
- **LIA (Linked Increases Algorithm):** Baseline multipath coupled CC
- **OLIA (Opportunistic LIA):** Improved congestion balancing
- **CC-OLIA:** Proposed enhancement with PLC and CSS

### ML-Enhanced:
- **SmartCC:** Neural network-based for MPTCP
- **DeepCC:** Deep RL for congestion control
- **D-OLIA:** Loss classification for MPTCP

---

## Scheduler Algorithms

### Non-Learning Schedulers:
1. **Round Robin:** Simple cyclic distribution
2. **Min-RTT:** Path with lowest RTT
3. **Weighted:** Static/dynamic weights
4. **Lowest Redundancy:** Block-based scheduling
5. **Block Scheduler:** Minimizes head-of-line blocking

### Learning-Based Schedulers:
1. **FQ-SAT:** Fuzzy Q-learning adaptive scheduler
2. **M-Peekaboo:** Learning-based for MPQUIC
3. **RL-based schedulers:** Various DRL/Q-learning approaches

---

## Network Topologies & Testbeds

### Simulation Tools:
- **NS-3:** Network Simulator 3 (most common)
- **MININET:** SDN/emulation testbed
- **OMNeT++:** Alternative simulator
- **MATLAB:** For algorithm development

### Mobility Models:
- **Random Waypoint 2D/3D**
- **Random Walk**
- **Gauss-Markov**
- **Reference Point Group Mobility (RPGM)**
- **Manhattan Grid**

### Network Scenarios:
- Shared bottleneck vs non-shared bottleneck
- Heterogeneous wireless networks (WiFi + cellular)
- Dynamic wireless with mobile nodes
- Data center networks
- IoT/edge scenarios

---

## Performance Metrics Summary

### Throughput Improvements:
- CC-OLIA: 34.7% - 45.7% improvement over OLIA
- Various MPQUIC schedulers: 10-30% over single-path
- FQ-SAT: Significant gains in dynamic conditions

### Latency Reductions:
- Typical: 20-60% reduction in latency
- Packet loss: Up to 17% reduction (Evaluating MPQUIC schedulers)
- HTTP/3 prioritization: Up to 62% improvement

### Fairness Metrics:
- Jain's Fairness Index commonly used
- Target: >0.9 for fair multipath allocation
- Balance between efficiency and fairness

---

## Key Insights for AI-Driven MP-QUIC Implementation

### 1. Hybrid Approaches Work Best
- Combine traditional algorithms (OLIA) with ML enhancements
- Use ML for specific decisions (classification, tuning) not end-to-end
- Maintain safety guarantees with rule-based fallbacks

### 2. State Representation is Critical
- Include both current and historical metrics
- Balance granularity (too detailed = slow learning)
- Consider computational overhead for real-time operation

### 3. Reward Function Design
- Multi-objective rewards (throughput + latency + fairness)
- Penalty terms for undesirable behavior (packet loss, starvation)
- Consider long-term vs short-term trade-offs

### 4. Training Strategies
- Offline training in simulation (NS-3/MININET)
- Online fine-tuning in real networks
- Transfer learning across scenarios

### 5. Practical Considerations
- Implementation in Go (QUIC-GO) or C++ (QUICHE)
- Integration with existing congestion controllers
- Measurement overhead minimization

---

## Recommended Next Steps

1. **Implementation Priority:**
   - Start with FQ-SAT scheduler (fuzzy Q-learning)
   - Add CC-OLIA congestion control enhancements
   - Explore RL-based stream prioritization

2. **Testbed Setup:**
   - Build MININET/NS-3 testbed
   - Implement baseline schedulers for comparison
   - Create diverse mobility scenarios

3. **ML Model Development:**
   - State space: RTT, throughput, loss, CWND per path
   - Action space: Path selection, rate allocation
   - Reward: Weighted combination of throughput, latency, fairness

4. **Evaluation Metrics:**
   - Throughput (aggregate and per-flow)
   - Latency (p50, p95, p99)
   - Fairness (Jain's index)
   - Stability (variance over time)
   - Computational overhead

---

## File Locations

- **Full Analysis:** `/tmp/comprehensive_paper_analysis.txt` (166,384 characters, 3,667 lines)
- **Categories:**
  - MP-QUIC: `/home/ross/hafid/quic27/paper/organized/mp-quic/` (5 papers)
  - QUIC Protocol: `/home/ross/hafid/quic27/paper/organized/quic-protocol/` (16 papers)
  - ML-Networking: `/home/ross/hafid/quic27/paper/organized/ml-networking/` (12 papers)
  - IoT-Edge: `/home/ross/hafid/quic27/paper/organized/iot-edge/` (8 papers)
  - General-Networking: `/home/ross/hafid/quic27/paper/organized/general-networking/` (52 papers)

---

**Analysis completed by:** Claude Code (Anthropic)
**Method:** Automated PDF text extraction with regex-based information extraction
**Date:** 2026-01-17
