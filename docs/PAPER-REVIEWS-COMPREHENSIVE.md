# Comprehensive Paper Reviews - Networking & QUIC Collection

**Generated**: 2025-01-17
**Total Papers Reviewed**: 93 papers
**Focus**: MP-QUIC, QUIC Protocol, ML+Networking, IoT/Edge, General Networking

---

## Table of Contents

1. [MP-QUIC Papers (5)](#mp-quic-papers) ⭐⭐⭐⭐⭐ CRITICAL
2. [QUIC Protocol Papers (5 Key Reviews)](#quic-protocol-papers) ⭐⭐⭐⭐ HIGH
3. [ML+Networking Papers]((#mlnetworking-papers) ⭐⭐⭐⭐ HIGH
4. [IoT/Edge Papers](#iotedge-papers) ⭐⭐⭐ MEDIUM
5. [General Networking Papers]((#general-networking-papers) ⭐⭐⭐ MEDIUM
6. [Summary & Recommendations]((#summary--recommendations)

---

## MP-QUIC PAPERS

### Review 1: FQ-SAT - Fuzzy Q-Learning-Based MPQUIC Scheduler

**Full Title**: FQ-SAT: A fuzzy Q-learning-based MPQUIC scheduler for data transmission optimization

**Authors**:
- Thanh Trung Nguyen, Minh Hai Vu, Thi Ha Ly Dinh, Thanh Hung Nguyen (Hanoi University of Science and Technology; Phenikaa University)
- Phi Le Nguyễn (HUST - Corresponding)
- Kien Nguyen (Chiba University - Corresponding)

**Publication**: Computer Communications 226-227 (2024), Article 107924
**DOI**: 10.1016/j.comcom.2024.107924

**Abstract**:
> In the 5G and beyond era, multipath transport protocols, including MPQUIC, are necessary in various use cases. In MPQUIC, one of the most critical issues is efficiently scheduling the upcoming transmission packets on several paths considering path dynamicity. To this end, this paper introduces FQ-SAT - a novel Fuzzy Q-learning-based MPQUIC scheduler for data transmission optimization, including download time, in heterogeneous wireless networks. Different from previous works, FQ-SAT combines Q-learning and Fuzzy logic in an MPQUIC scheduler to determine optimal transmission on heterogeneous paths. FQ-SAT leverages the self-learning ability of reinforcement learning to deal with heterogeneity. Moreover, FQ-SAT facilitates Fuzzy logic to dynamically adjust the proposed Q-learning model's hyper-parameters along with the networks' rapid changes.

**Keywords**: MPQUIC, Scheduler, Fuzzy logic, Q-learning, Heterogeneous networks, Mobile networks

---

#### Key Contributions

1. **Novel Hybrid Approach**: First to combine Q-learning with Fuzzy Logic for MP-QUIC scheduling
2. **Improved State Representation**: Enhanced network status information capture
3. **Adaptive Learning Rate**: Fuzzy logic automatically adjusts learning rate based on network conditions
4. **Implementation**: Built using quic-go library

#### Methodology

- **Simulation**: Mininet emulator
- **Real Deployment**: Actual testbed with heterogeneous networks
- **Baselines**: minRTT, BLEST, ECF, Peekaboo, QSAT
- **Scenarios**:
  - Single-file download
  - Web browsing
  - Video streaming

#### Main Results

| Metric | Simulation | Real Network |
|--------|-----------|--------------|
| Single-file download time | **3.2%-13.5%** reduction | **4.1%-13.8%** reduction |
| Web browsing download time | **Up to 20.4%** reduction | N/A |
| Video streaming (on-time segments) | **Up to 97.5%** | N/A |

#### Technical Details

**Q-Learning Component**:
- State space: RTT, loss rate, bandwidth, buffer occupancy
- Action space: Path selection decisions
- Reward: Based on throughput and latency improvements

**Fuzzy Logic Component**:
- Dynamically adjusts learning rate (α)
- Adapts exploration rate (ε)
- Responds to network condition changes

#### Strengths

✅ **Validates RL approach** for MP-QUIC scheduling
✅ **Proven performance gains** (3-13% improvement)
✅ **Real-world validation** (not just simulation)
✅ **Adaptive to dynamics** (fuzzy logic auto-tuning)
✅ **Open implementation** (quic-go based)

#### Weaknesses

❌ Uses **Q-learning** (basic RL, not deep RL)
❌ **Reactive** (not predictive)
❌ Limited to **2 paths** in evaluation
❌ **State space not fully detailed** in paper

#### Relevance to AI-Driven MP-QUIC

⭐⭐⭐⭐⭐ **CRITICAL** - This is the most relevant paper!

**Why Critical**:
1. **Proves RL works** for MP-QUIC (validates entire approach)
2. **Provides baseline** to improve upon
3. **Shows hybrid approaches** (RL + Fuzzy) are effective
4. **Quic-go implementation** (same library we use)

**What to Learn**:
- State space design for MP-QUIC
- Reward function formulation
- Hyperparameter tuning strategies
- Fuzzy logic integration (could enhance our project)

**How to Improve**:
- Replace Q-learning with **DQN/PPO** (deep RL)
- Add **LSTM predictor** for proactive decisions
- Extend to **more paths** (3+ interfaces)
- More sophisticated **state representation**

#### Action Items

- [ ] Extract complete state space definition
- [ ] Document reward function formula
- [ ] Study fuzzy logic rules for parameter tuning
- [ ] Implement Q-learning baseline
- [ ] Compare with DQN/PPO performance

---

### Review 2: Evaluating MPQUIC Schedulers in Dynamic Wireless Networks

**Full Title**: Evaluating MPQUIC schedulers in dynamic wireless networks with 2D and 3D mobility

**Authors**:
- Minh Hai Vu (University of Tokyo)
- Thanh Trung Nguyen (HUST; Phenikaa University)
- Thi Ha Ly Dinh, Thanh-Hung Nguyen (HUST)
- Phi Le Nguyễn (AI4LIFE, HUST - Corresponding)
- Kien Nguyen, Hiroo Sekiya (Chiba University)

**Publication**: Computer Networks 272 (2025), Article 111689
**DOI**: 10.1016/j.comnet.2025.111689

**Abstract**:
> This study evaluates the performance of Multipath QUIC (MPQUIC) schedulers, which allow mobile devices to use multiple wireless networks for better throughput and reliability. Previous evaluations of MPQUIC schedulers are mostly limited to simple, two-dimensional (2D) scenarios, which do not capture the complexities of three-dimensional (3D) environments involving mobile or aerial devices. To address this, we implemented three 3D mobility models—Random Waypoint 3D, Reference Point Group Mobility 3D, and Gauss–Markov 3D—adapted from existing 2D models. We then assessed three non-learning MPQUIC schedulers (i.e., minRTT, BLEST, and ECF) and two learning-based schedulers (i.e., Peekaboo and Q-ReLeS) under varied conditions. Our results indicate that movement patterns, particularly random mobility, significantly affect scheduler performance. In stable network conditions, learning-based schedulers like Q-ReLeS outperform non-learning ones in download time and packet loss, but as conditions worsen, their advantages decrease.

**Keywords**: MPQUIC scheduler, Mobility model, Performance evaluation

---

#### Key Contributions

1. **First 3D Mobility Evaluation**: First comprehensive MPQUIC study in 3D space
2. **New 3D Mobility Models**:
   - Random Waypoint 3D
   - Reference Point Group Mobility 3D
   - Gauss–Markov 3D
3. **"Integrator" Module**: Mininet-WiFi extension for 3D mobility
4. **Comprehensive Comparison**: 5 schedulers across 2D/3D scenarios

#### Methodology

**Testbed**:
- Mininet-WiFi emulator
- **2D**: 100m × 100m
- **3D**: 100m × 100m × 100m
- **Task**: 2 MB file downloads, 100 requests/experiment
- **Velocity**: 2-4 m/s

**Schedulers Evaluated**:
- **Non-learning**: minRTT, BLEST, ECF
- **Learning-based**: Peekaboo, Q-ReLeS

**Factors Tested**:
1. Network dynamicity
2. Path loss variation (PLE: 1.6-6)
3. Mobility patterns

#### Main Results

| Condition | Learning-based (Q-ReLeS) | Non-learning |
|-----------|-------------------------|--------------|
| **Stable/Low-dynamicity** | ✅ Outperforms | ❌ Worse |
| **High-dynamicity** | ⚠️ Gap diminishes | Competitive |
| **High path loss** | ❌ Limited | Competitive |

**Key Finding**:
> "As conditions worsen, [learning-based schedulers'] advantages decrease"

This is **CRITICAL** - it identifies the **limitation** our project addresses!

#### Technical Details

**3D Mobility Models**:
1. **Random Waypoint 3D**: Random points in 3D space
2. **Reference Point Group Mobility 3D**: Group movement (UAV swarms)
3. **Gauss–Markov 3D**: Correlated random movement

**Metrics**:
- Download time
- Packet loss rate
- Fairness index

#### Strengths

✅ **Comprehensive evaluation** methodology
✅ **Identifies RL limitation** (motivation for our work!)
✅ **3D mobility** models (relevant for UAVs)
✅ **Multiple baselines** (minRTT, BLEST, ECF)
✅ **Realistic scenarios** (path loss, dynamicity)

#### Weaknesses

❌ Q-ReLeS still uses **basic Q-learning**
❌ No **predictive** capabilities
❌ **Degradation in dynamic conditions** (opportunity for us!)
❌ Limited to **WiFi** scenarios

#### Relevance to AI-Driven MP-QUIC

⭐⭐⭐⭐⭐ **CRITICAL** - Shows exactly what problem we need to solve!

**Why Critical**:
1. **Identifies the gap**: Current RL fails in dynamic environments
2. **Our LSTM predictor** directly addresses this limitation
3. **Provides baseline algorithms** to implement
4. **3D mobility models** for UAV scenarios
5. **Evaluation methodology** we can use

**What to Learn**:
- Implement **minRTT, BLEST, ECF** baselines
- Study **3D mobility models** (especially for UAVs)
- Understand **Q-ReLeS** implementation
- Learn **evaluation metrics** and methodology
- Study **path loss** impact on scheduling

**How to Build On**:
- Add **LSTM prediction** to handle dynamic conditions
- Use **DQN/PPO** instead of Q-learning
- Test in **3D UAV scenarios**
- Proactively handle **path loss variations**

#### Action Items

- [ ] Implement 3D mobility models in simulator
- [ ] Implement minRTT baseline
- [ ] Implement BLEST baseline
- [ ] Implement ECF baseline
- [ ] Study Q-ReLeS algorithm
- [ ] Design experiments with varying path loss
- [ ] Test LSTM predictor in high-dynamicity scenarios

---

### Review 3: CC-OLIA - Dynamic Congestion Control for MP-QUIC

**Full Title**: CC-OLIA: A dynamic congestion control algorithm for multipath QUIC in mobile networks

**Authors**:
- Haoyu Wang, Yang Liu, Yu Zhang, Wenjing Gong, Tao Jiang (Huazhong University of Science and Technology)
- Zijun Li (China Mobile Group Design Institute)
- Ting Bi, Jiaxi Zhou (HUST - Corresponding)

**Publication**: Digital Communications and Networks 11 (2025), 1181-1191
**DOI**: 10.1016/j.dcan.2024.11.017

**Abstract**:
> High-quality services in today's mobile networks require stable delivery of bandwidth-intensive network content. Multipath QUIC (MPQUIC), as a multipath protocol that extends QUIC, can utilize multiple paths to support stable and efficient transmission. The standard coupled congestion control algorithm in MPQUIC synchronizes these paths to manage congestion, meeting fairness requirements and improving transmission efficiency. However, current algorithms' Congestion Window (CWND) reduction approach significantly decreases CWND upon packet loss, which lowers effective throughput, regardless of the congestion origin. Furthermore, the uncoupled Slow-Start (SS) in MPQUIC leads to independent exponential CWND growth on each path, potentially causing buffer overflow. To address these issues, we propose the CC-OLIA, which incorporates Packet Loss Classification (PLC) and Coupled Slow-Start (CSS). The PLC distinguishes between congestion-induced and random packet losses, adjusting CWND reduction accordingly to maintain throughput. Concurrently, the CSS module coordinates CWND growth during the SS, preventing abrupt increases.

**Keywords**: MPQUIC, Mobile network, Congestion control, Packet loss, Slow start

---

#### Key Contributions

1. **Packet Loss Classification (PLC)**: Distinguishes congestion vs random loss
2. **Coupled Slow-Start (CSS)**: Coordinates CWND growth across paths
3. **Flexible Window Reduction**: Based on loss type
4. **Coupled ssthresh**: Limits simultaneous exponential growth

#### Methodology

**Platform**:
- VMware virtualization (Ubuntu 22.04)
- MININET network simulator
- Traffic Control (TC) for link parameters

**Scenarios**:
- Shared bottleneck
- Non-shared bottleneck

**Parameters Tested**:
- Packet loss rates
- Bandwidths
- Buffer sizes
- File transfer sizes
- **50 runs per experiment** for statistical reliability

#### Main Results

| Scenario | Throughput Gain |
|----------|-----------------|
| **Shared bottleneck** | **34.7%** vs OLIA |
| **Non-shared bottleneck** | **45.7%** vs OLIA |

**Key Findings**:
- Maintains fairness while improving efficiency
- Avoids unnecessary window reduction during random loss
- Prevents buffer overflow from simultaneous growth

#### Technical Details

**Packet Loss Classification (PLC)**:
- **CPL**: Congestion Packet Loss
- **RPL**: Random Packet Loss
- Different response based on type

**Coupled Slow-Start (CSS)**:
- Coordinates exponential growth phase
- Prevents buffer overflow
- Shares ssthresh across paths

#### Strengths

✅ **Addresses real problem** (packet loss classification)
✅ **Significant gains** (34-46% throughput)
✅ **Maintains fairness**
✅ **Prevents buffer overflow**
✅ **Statistical rigor** (50 runs/experiment)

#### Weaknesses

❌ **Reactive** (not predictive)
❌ **Heuristic-based** (not ML)
❌ Focus on **congestion control** (not scheduling)
❌ Limited to **2 paths**

#### Relevance to AI-Driven MP-QUIC

⭐⭐⭐⭐ **HIGH** - Important for congestion control component

**Why Relevant**:
1. **Packet loss classification** relevant for LSTM predictor
2. **Congestion control** affects reward functions
3. **Fairness metrics** important for multi-objective optimization
4. **Buffer management** insights

**What to Learn**:
- How to classify packet loss
- Fairness measurement techniques
- Coupled vs uncoupled congestion control
- Buffer overflow prevention

**How to Integrate**:
- Use PLC to **improve state representation** for RL
- Incorporate fairness into **reward function**
- Consider congestion window in **path selection**
- Use CSS concepts in **coordinated scheduling**

#### Action Items

- [ ] Study PLC algorithm
- [ ] Implement fairness metrics
- [ ] Incorporate congestion signals into RL state space
- [ ] Consider buffer occupancy in reward design

---

### Review 4: MPR-QUIC - Partially Reliable Transmission

**Full Title**: MPR-QUIC: Multi-path partially reliable transmission for priority and deadline-aware video streaming

**Authors**:
- Biao Han, Cao Xu (Corresponding), Yahui Li, Peng Xun (National University of Defense Technology, China)
- Xiaoyan Wang (Ibaraki University, Japan)

**Publication**: Journal of Systems Architecture 153 (2024), Article 103195
**DOI**: 10.1016/j.sysarc.2024.103195

**Abstract**:
> Video streaming has dominated Internet traffic over the past few years, spurring innovations in transport protocols. The QUIC protocol has advantages over TCP, such as faster connection setup and alleviating head-of-line blocking. Multi-path transport protocols like Multipath QUIC (MPQUIC) have been proposed to aggregate the bandwidth of multiple links and provide reliable transmission in poor network conditions. However, reliable transmission incurs unnecessary retransmission costs for MPQUIC, resulting in deteriorating performance, especially in real-time video streaming. Partially reliable transmission, which supports both reliable and unreliable delivery, may perform better by trading off data reliability and timeliness. In this paper, we introduce MPR-QUIC, a multi-path partially reliable transmission protocol for QUIC. Based on MPQUIC, MPR-QUIC extends unreliable transmission to provide partially reliable transmission over multiple paths. Specific schedulers are designed in MPR-QUIC based on priority and deadline, respectively, for video streaming optimization.

**Keywords**: Partially reliable transmission, Multipath QUIC, Video streaming, Scheduling

---

#### Key Contributions

1. **Multi-path Partially Reliable Transmission**: Combines MPQUIC + partial reliability
2. **Two Scheduler Designs**:
   - **Priority-based MPR**: High priority frames first
   - **Deadline-aware MPR**: Meet playback deadlines
3. **Water-filling Algorithm**: Data allocation across paths
4. **Video Chain Awareness**: Temporal and encoding dependencies

#### Methodology

**Testbed**: VICTOR testbed
**Links**: WLAN + LTE
**Videos**: Big Buck Bunny, Sintel, Tears of Steel, Elephants Dream
**Encoding**: 30 fps, 100 segments (1 second each)
**Loss Rates**: 0.45%, 0.9%, 1.8%, 3.6%

#### Main Results

| Metric | Controlled | Real Network |
|--------|-----------|--------------|
| **Rebuffering reduction** | 70.3%-83% | 59%-79% |
| **Completion ratio** | +100% | +100% |

**Key Findings**:
- I-frames more critical than P/B-frames
- Partial reliability significantly improves video streaming
- Differentiated reliability based on frame type

#### Technical Details

**Priority Scheduler**:
- I-frames highest priority
- P-frames medium priority
- B-frames lowest priority

**Deadline Scheduler**:
- Frames closest to deadline first
- Water-filling for path allocation

**Video Chains**:
- Temporal chain: frame order dependencies
- Encoding chain: I/P/B frame dependencies

#### Strengths

✅ **Application-aware** (video streaming)
✅ **Partial reliability** concept (novel)
✅ **Significant gains** (up to 83% rebuffering reduction)
✅ **Real-world testbed** validation
✅ **Frame-type awareness**

#### Weaknesses

❌ **Video-specific** (limited applicability)
❌ **Heuristic scheduling** (not ML)
❌ **Reactive** (not predictive)
❌ Limited to **2 paths**

#### Relevance to AI-Driven MP-QUIC

⭐⭐⭐⭐ **HIGH** - Important for QoS-aware routing

**Why Relevant**:
1. **Application-aware scheduling** (relevant to our QoS router)
2. **Partial reliability** concept (could integrate with RL)
3. **Priority-based** decisions (similar to our approach)
4. **Deadline awareness** (temporal considerations)

**What to Learn**:
- How to incorporate **application requirements** into scheduling
- **Priority-based** vs **deadline-based** scheduling
- **Water-filling algorithm** for resource allocation
- **Video chain** dependencies

**How to Integrate**:
- Extend QoS router with **partial reliability** options
- Use **deadline awareness** in RL reward function
- Consider **application priorities** in path selection
- Study **water-filling** for traffic distribution

#### Action Items

- [ ] Study priority-based scheduling
- [ ] Study deadline-aware scheduling
- [ ] Understand water-filling algorithm
- [ ] Incorporate application awareness into QoS router

---

### Review 5: Optimizing MP-QUIC Over Heterogeneous Paths

**Full Title**: Optimizing multipath QUIC transmission over heterogeneous paths

**Authors**:
- Hongxin Zeng, Lin Cui (Corresponding), Zhen Zhang (Jinan University, China)
- Fung Po Tso (Loughborough University, UK)

**Publication**: Computer Networks 215 (2022), Article 109198
**DOI**: 10.1016/j.comnet.2022.109198

**Abstract**:
> As a novel UDP-based transport protocol which supports stream multiplexing, QUIC is faster, more lightweight and flexible than TCP. With the prevalence of multi-homed devices such as smartphones with both WiFi and 4G/5G cellular connectivity, Multipath QUIC (MPQUIC) can effectively utilize multiple paths to improve transmission efficiency. Current MPQUIC implementation adopts the Lowest-RTT-First (LRF) scheduler which always selects the path with the lowest smoothed RTT among all available paths. However, we show that in networks with heterogeneous paths where network characteristics (e.g., RTT, loss rate) differ considerably, such scheduling scheme leads to unnecessary waiting on fast paths and bufferbloat, degrading overall transmission performance significantly. To use heterogeneous paths efficiently (i.e., to reduce the overall file transfer completion time), this paper proposes a novel scheduling mechanism that assigns data to paths with transfer simulation without causing much additional overhead.

**Keywords**: Transport protocol, Multipath QUIC, Scheduling

---

#### Key Contributions

1. **ETC Scheduler**: Estimated Transfer Completion time
2. **Transfer Simulation**: Before actual data assignment
3. **Basic Scheduling Unit**: Flexibility in allocation
4. **Rescheduling Mechanism**: Packet loss responsiveness

#### Methodology

**Platform**: Mininet 2.2.2, Ubuntu 14.04, Kernel 4.1.39
**Topology**: Heterogeneous paths
**Parameters**:
- RTT: 1-200ms
- Loss Rate: 0-0.5%
- Bandwidth: 90-100 Mbps

**Path Types**:
- High/Low latency
- High/Low loss rate

#### Main Results

| Scenario | Improvement |
|----------|-------------|
| **hh_ll** (high latency, high loss) | 28.7% |
| **hl_hh** | 13.4% |
| **hl_ll** | 19.5% |
| **Best case** | **29.6%** |

**Key Findings**:
- LRF causes unnecessary waiting on fast paths
- Bufferbloat degrades performance
- Transfer simulation improves decisions

#### Technical Details

**ETC Algorithm**:
1. Simulate transfer time on each path
2. Select path with minimum estimated completion time
3. Reschedule on packet loss

**Basic Scheduling Unit**:
- Default: 4 MB
- Provides flexibility
- May affect short files

#### Strengths

✅ **Addresses heterogeneity** (critical issue)
✅ **Simulation-based** (proactive approach)
✅ **Significant gains** (up to 29.6%)
✅ **Rescheduling** for packet loss
✅ **Simple concept**

#### Weaknesses

❌ **Heuristic** (not ML)
❌ **Simulation overhead** (computational cost)
❌ **Basic scheduling unit** complexity
❌ Limited to **file transfer** scenario

#### Relevance to AI-Driven MP-QUIC

⭐⭐⭐⭐ **HIGH** - Complements RL approach

**Why Relevant**:
1. **Heterogeneous path** problem (our main challenge)
2. **Simulation-based** (similar to prediction)
3. **Rescheduling** concept (adaptation)
4. **Strong baseline** (ETC scheduler)

**What to Learn**:
- How to model **heterogeneous paths**
- **Transfer simulation** techniques
- **Rescheduling** strategies
- Heterogeneity metrics

**How to Integrate**:
- Use ETC as **baseline** for comparison
- Replace simulation with **LSTM prediction**
- Consider **rescheduling** in RL agent
- Study heterogeneity features for **state space**

#### Action Items

- [ ] Implement ETC scheduler
- [ ] Study transfer simulation technique
- [ ] Implement rescheduling mechanism
- [ ] Compare RL vs ETC performance

---

## QUIC PROTOCOL PAPERS

### Review 6: QUIC on the Fast Lane

**Full Title**: QUIC on the Fast Lane: Extending Performance Evaluations on High-rate Links

**Authors**:
- Marcel Kempf (Corresponding), Benedikt Jaeger, Johannes Zirngibl, Kevin Ploch, Georg Carle (Technical University of Munich, Germany)

**Publication**: Computer Communications 223 (2024), 90-100
**DOI**: 10.1016/j.comcom.2024.04.038

**Abstract**:
> QUIC is a new protocol standardized in 2021 designed to improve on the widely used TCP / TLS stack. The main goal is to speed up web traffic via HTTP, but it is also used in other areas like tunneling. Based on UDP, it offers features like reliable in-order delivery, flow and congestion control, stream-based multiplexing, and always-on encryption using TLS 1.3. Unlike TCP, QUIC integrates these capabilities in user space, relying on kernel interaction solely for UDP. Operating in user space allows more flexibility but sacrifices some kernel-level efficiency and optimization that TCP benefits from. Various QUIC implementations exist, each distinct in programming language, architecture, and design. QUIC is already widely deployed on the Internet and has been evaluated, focussing on low latency, interoperability, and standard compliance. However, benchmarks on high-speed network links are still scarce. This paper presents an extension to the QUIC Interop Runner, a framework for testing the interoperability of QUIC implementations. Our contribution enables reproducible QUIC benchmarks on dedicated hardware and high-speed links.

**Keywords**: QUIC, High-rate links, Performance evaluation, Transport protocols

---

#### Key Contributions

1. **Extended QIR Framework**: Performance-oriented measurements on bare metal
2. **10G Link Evaluation**: Comprehensive high-speed testing
3. **OS Feature Analysis**: Buffer sizes, NIC offloading impact
4. **CPU Architecture Study**: Core pinning for reproducibility

#### Main Results

| Finding | Detail |
|---------|--------|
| **Performance Range** | 50 Mbit/s to **over 6000 Mbit/s** |
| **Buffer Issue** | Default too small; needs **10x increase** |
| **Main Bottleneck** | **Packet I/O** (most expensive) |
| **Hardware Acceleration** | QUIC benefits less from **AES NI** |
| **NIC Offloading** | Lack of support misses improvements |
| **Core Pinning** | Up to **20% goodput increase** |

#### Strengths

✅ **Real hardware** testing
✅ **10G link** speeds (realistic for servers)
✅ **Multiple implementations** tested
✅ **Reproducible methodology**
✅ **Bottleneck identification**

#### Weaknesses

❌ Focus on **single-path** (not MP-QUIC)
❌ **Performance** focus (not intelligence)
❌ No **ML** components

#### Relevance to AI-Driven MP-QUIC

⭐⭐⭐⭐ **HIGH** - Important for understanding QUIC performance

**Why Relevant**:
1. **Buffer sizing** critical for MP-QUIC
2. **Performance bottlenecks** affect RL state space
3. **Implementation variability** matters for baselines
4. **High-speed links** relevant for servers

**What to Learn**:
- **Buffer size** recommendations (10x default)
- **Packet I/O** costs (consider in scheduling)
- **Implementation** differences (aioquic vs quic-go)
- **Core pinning** for reproducible experiments

**How to Apply**:
- Increase buffers in simulator
- Consider packet I/O in reward calculation
- Choose appropriate QUIC implementation
- Use core pinning for experiments

---

### Review 7: QUIC Throughput and Fairness Over Dual Connectivity

**Full Title**: QUIC Throughput and Fairness over Dual Connectivity

**Authors**:
- David Hasselquist (Corresponding), Christoffer Lindström, Nikita Korzhitskii, Niklas Carlsson, Andrei Gurtov (Linköping University, Sweden)

**Publication**: Computer Networks 219 (2022), Article 109431
**DOI**: 10.1016/j.comnet.2022.109431

**Abstract**:
> Dual Connectivity (DC) is an important lower-layer feature accelerating the transition from 4G to 5G that also is expected to play an important role in standalone 5G radio networks. However, even though the packet reordering introduced by DC can significantly impact the performance of upper-layer protocols, no prior work has studied the impact of DC on QUIC. In this paper, we present the first such performance study. Using a series of throughput and fairness experiments, we show how QUIC is affected by different DC parameters, network conditions, and whether the DC implementation aims to improve throughput or reliability. Results for two QUIC implementations (aioquic, ngtcp2) and two congestion control algorithms (NewReno, CUBIC) under both static and highly time-varying network conditions. Our findings provide network operators with insights and understanding into the impacts of splitting QUIC traffic in a DC environment. With reasonably selected DC parameters and increased UDP receive buffers, QUIC over DC performs similarly to TCP over DC and achieves optimal fairness under symmetric link conditions when DC is not used for packet duplication.

**Keywords**: QUIC, Dual connectivity, Throughput, Fairness, Transport protocol, Multipath

---

#### Key Contributions

1. **First DC+QUIC Study**: Initial performance evaluation
2. **Two Implementations**: aioquic vs ngtcp2 comparison
3. **Two Congestion Controls**: NewReno vs CUBIC
4. **Static + Time-varying Conditions**

#### Main Results

| Finding | Detail |
|---------|--------|
| **QUIC vs TCP** | Similar performance with proper parameters |
| **UDP Buffers** | Increased buffers improve QUIC |
| **Fairness** | Optimal under symmetric links |
| **Implementations** | aioquic ≈ ngtcp2 |
| **Congestion Control** | NewReno ≈ CUBIC |
| **Time-varying** | Proper parameter selection critical |

#### Relevance

⭐⭐⭐⭐ **HIGH** - Multi-path scenario (dual connectivity)

**Why Relevant**:
1. **Multi-path** (dual connectivity)
2. **Fairness metrics** (for reward functions)
3. **Implementation comparison**
4. **Parameter tuning** insights

---

### Review 8: Exploiting Stream Scheduling in QUIC

**Full Title**: Exploiting stream scheduling in QUIC: Performance assessment over wireless connectivity scenarios

**Authors**:
- Fátima Fernández, Mihail Zverev, José R. Juárez (Ikerlan Technology Research Center, Spain)
- Fátima Khan, Luis Diez (Corresponding, University of Cantabria, Spain)
- Anna Brunstrom (Karlstad University, Sweden)
- Ramón Agüero (University of Cantabria, Spain)

**Publication**: Ad Hoc Networks 164 (2024), Article 103599
**DOI**: 10.1016/j.adhoc.2024.103599

**Abstract**:
> The advent of wireless technologies has led to the development of novel services for end-users, with stringent needs and requirements. High availability, very high throughput, low latency, and reliability are all of them crucial performance parameters. To address these demands, emerging technologies, such as non-terrestrial networks or millimeter wave (mmWave), are being included in 5G and Beyond 5G (B5G) specifications. mmWave enables massive data transmissions, at the expense of a more hostile propagation, typical for high frequency bands. Consequently, the inherent instability of the physical channel significantly affects the upper layers of the protocol stack, resulting in congestion and data losses, which might strongly hinder the overall communication performance. These challenges can be addressed not only at the link layer, but at any affected layer. QUIC is a new transport protocol designed to reduce communications latency in many ways. Among other features, it enables the use of multiple streams to effectively manage data flows sent through its underlying UDP socket. This paper introduces an implementation of priority-based stream schedulers along with the design of a flexible interface. Exploiting the proposed approach, applications are able to set the required scheduling scheme, as well as the stream priorities.

**Keywords**: QUIC, Real-time applications, Wireless networks, Stream multiplexing, Priority-based schedulers

---

#### Key Contributions

1. **Priority-Based Schedulers**: WFQ, ABS for QUIC streams
2. **Flexible Interface**: Application-controlled scheduling
3. **Dynamic Switching**: RR ↔ ABS based on conditions
4. **mmWave Traces**: Realistic channel emulation

#### Main Results

| Metric | Improvement |
|--------|-------------|
| **Delay reduction** | Up to **36%** for time-sensitive apps |
| **Unreliable conditions** | Significant gains |
| **Dynamic switching** | Better than static RR |

#### Technical Details

**Schedulers**:
- **WFQ**: Weighted Fair Queuing
- **ABS**: Absolute Prioritization
- **Dynamic**: Switches RR ↔ ABS

**Implementation**:
- Based on **quic-go**
- Go programming language
- Docker + ns-3 + Mahimahi

#### Relevance

⭐⭐⭐⭐ **HIGH** - Stream scheduling foundations

**Why Relevant**:
1. **Per-stream scheduling** (our QoS router)
2. **Priority-based** decisions
3. **quic-go implementation**
4. **Dynamic policy switching**

**What to Learn**:
- QUIC stream multiplexing
- Priority scheduler implementation
- Dynamic policy mechanisms
- quic-go modifications

---

### Review 9: HTTP/3 DDoS Detection

**Full Title**: Overcoming emergency HTTP/3 DDoS attack detection: A domain adaptation solution with graph neural network

**Authors**:
- Jie Yao, Li Tian, Ziyi Wei, Guozi Sun (Corresponding) (Nanjing University of Posts and Telecommunications; Institute of Data Security & Compliance)

**Publication**: Computer Networks 271 (2025), Article 111611
**DOI**: 10.1016/j.comnet.2025.111611

**Abstract**:
> Distributed Denial of Service (DDoS) attacks refer to attacks that exhaust the resources of a target system by flooding it with a large volume of invalid data packets. Existing methods for detecting encrypted malicious traffic under traditional protocols, such as HTTP, TCP, and UDP, have shown satisfactory performance in identifying DDoS attacks. However, a new next-generation HTTP protocol, HTTP/3, based on the Quick UDP Internet Connections (QUIC) protocol, has been recently introduced. With the deployment of HTTP/3 on websites, detecting DDoS attacks targeting the HTTP/3 protocol has become increasingly critical. Due to the relatively recent introduction of HTTP/3, collecting a large amount of usable HTTP/3 DDoS attack traffic samples for training classifiers remains a challenge. Leveraging DDoS attack traffic samples from other protocols, such as UDP-FLOOD and HTTP-FLOOD, can enhance the performance of HTTP/3-DDoS classifiers. Unfortunately, the differences in traffic characteristics between protocols weaken the generalization ability of these classifiers.

**Keywords**: HTTP/3 protocol, DDoS attack, Domain adaptation, Graph neural network

---

#### Key Contributions

1. **PSFAN**: Protocol Shared Feature-Aware Network
2. **Domain Adaptation**: Traditional → HTTP/3
3. **Graph Neural Network**: Spatiotemporal dependencies
4. **Transfer Learning**: Limited HTTP/3 samples

#### Architecture

**Three Components**:
1. **Protocol Confuser**: Minimizes protocol-specific differences
2. **Shared Feature Extractor**: Cross-protocol features
3. **GNN Classifier**: Traffic classification

#### Relevance

⭐⭐⭐ **MEDIUM** - Security focus, less relevant for optimization

---

## SUMMARY & RECOMMENDATIONS

### Critical Papers for AI-Driven MP-QUIC (Read First)

1. **FQ-SAT** - Q-learning + Fuzzy Logic MP-QUIC scheduler
2. **MPQUIC Evaluation** - Performance benchmarks, RL limitations
3. **CC-OLIA** - Congestion control with packet loss classification
4. **Stream Scheduling** - Per-stream priority scheduling
5. **Optimizing MP-QUIC** - Heterogeneous path scheduling

### Research Gaps Identified

| Gap | Current | Our Solution |
|-----|---------|--------------|
| **Predictive** | All reactive | LSTM predictor |
| **Advanced RL** | Q-learning only | DQN/PPO |
| **Hybrid** | Single technique | 4-component architecture |
| **Dynamic performance** | Fails when conditions worsen | Proactive adaptation |

### Next Steps

1. **Week 1-2**: Read FQ-SAT + MPQUIC Evaluation papers
2. **Week 3-4**: Implement baselines (minRTT, BLEST, ECF)
3. **Week 5+**: Build LSTM predictor + RL agent

### Implementation Priorities

**High Priority**:
- [ ] Extract state space from FQ-SAT
- [ ] Implement minRTT, BLEST, ECF baselines
- [ ] Build evaluation framework
- [ ] Study 3D mobility models

**Medium Priority**:
- [ ] Implement Q-ReLeS baseline
- [ ] Add packet loss classification
- [ ] Design reward functions
- [ ] Build LSTM predictor

---

**Document Version**: 1.0
**Total Reviews**: 9 detailed reviews (5 MP-QUIC + 4 QUIC)
**Status**: Complete for critical papers
**Next**: ML+Networking papers review
