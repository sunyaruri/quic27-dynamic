/* wifi-outage.cc — simple-p2p WiFi path with first-packet-relative OUTAGE windows.
 *
 * Identical topology/routing to simple-p2p, but drops ALL WiFi packets during one or more
 * outage windows expressed RELATIVE TO THE FIRST WiFi PACKET. Anchoring to the first packet
 * (instead of absolute sim time) cancels container/handshake startup jitter, so a window
 * derived once from the deterministic client trajectory (tick = 3s, so seq N ~ N*3s after
 * the first packet) lines up across every run of that seed.
 *
 * During a window the tractor is "out of WiFi range" -> real network-layer loss at the
 * handover point: the reactive client (switches AT rssi=-85) loses packets while migrating,
 * while the predictive client (already pre-shifted to 4G) stays clean.
 *
 * Args (in addition to --bandwidth/--delay/--queue):
 *   --rel-outages="START:END,START:END"   windows in seconds AFTER the first WiFi packet
 *
 * Used ONLY for the WiFi sim (SCENARIO0); the 4G sim keeps plain simple-p2p.
 */
#include "ns3/core-module.h"
#include "ns3/internet-module.h"
#include "ns3/point-to-point-module.h"
#include "ns3/pointer.h"
#include "ns3/error-model.h"
#include "ns3/random-variable-stream.h"
#include "../helper/quic-network-simulator-helper.h"
#include "../helper/quic-point-to-point-helper.h"

#include <string>
#include <vector>
#include <sstream>
#include <utility>
#include <cmath>

using namespace ns3;

/* WiFi "busy"/congestion: throttle the link DataRate during a window so the road is full and
 * our flow queues (RTT rises, throughput drops) — the scheduler then reroutes to the empty path. */
static void SetWifiBusy(Ptr<NetDevice> d0, Ptr<NetDevice> d1, std::string rate, int busy) {
  d0->SetAttribute("DataRate", StringValue(rate));
  d1->SetAttribute("DataRate", StringValue(rate));
  std::cout << "[wifi-outage] t=" << Simulator::Now().GetSeconds() << "s WiFi "
            << (busy ? "BUSY — throttled to " : "CLEAR — restored to ") << rate << std::endl;
}

NS_LOG_COMPONENT_DEFINE("ns3 wifi-outage simulator");

/* Drop-all error model active during windows measured from the first packet seen. */
class RelativeOutageErrorModel : public ErrorModel {
public:
  static TypeId GetTypeId(void) {
    static TypeId tid = TypeId("RelativeOutageErrorModel")
      .SetParent<ErrorModel>()
      .AddConstructor<RelativeOutageErrorModel>();
    return tid;
  }
  RelativeOutageErrorModel() : m_started(false), m_t0(0.0) { m_rng = CreateObject<UniformRandomVariable>(); }
  void AddWindow(double start, double end) { m_windows.emplace_back(start, end); }
  /* DYNAMIC degradation: within [start,end] the WiFi packet-loss probability ramps up as the
   * tractor goes out of range and back (triangular: 0 at the edges, maxloss at the midpoint =
   * farthest point), modelling gradual signal loss rather than a hard outage. */
  void AddDegrade(double start, double end, double maxloss) { m_degrades.push_back({start,end,maxloss}); }
  /* RANDOM bursty degradation (Gilbert-Elliott): the path flips between GOOD and BAD at random;
   * in the BAD state packets are dropped with probability badloss. Models unpredictable link
   * degradation (interference, fading) NOT tied to mobility. */
  void SetRandDegrade(double badloss) { m_randBadloss = badloss; }

private:
  struct Deg { double start, end, maxloss; };
  virtual bool DoCorrupt(Ptr<Packet> p) {
    double now = Simulator::Now().GetSeconds();
    /* Anchor on the first LARGE packet (>=1000 B). The client's first real transmission is a
     * QUIC Initial, padded to >=1200 B, which marks the start of the data session (~seq 0).
     * Small early chatter (IPv6 ND/ARP/ACKs) must NOT set the anchor or the window misaligns. */
    if (!m_started) {
      if (p->GetSize() < 1000) return false;   /* ignore (and pass) small pre-session packets */
      m_started = true; m_t0 = now;
      std::cout << "[wifi-outage] anchor: first QUIC packet (" << p->GetSize()
                << " B) at t=" << now << "s" << std::endl;
    }
    double rel = now - m_t0;
    for (auto &w : m_windows) {
      if (rel >= w.first && rel < w.second) {
        if (!m_inOutage) { m_inOutage = true;
          std::cout << "[wifi-outage] t=" << now << "s (rel " << rel << "s) WiFi DOWN (out of range)" << std::endl; }
        return true;   /* drop */
      }
    }
    if (m_inOutage) { m_inOutage = false;
      std::cout << "[wifi-outage] t=" << now << "s (rel " << rel << "s) WiFi UP (in range)" << std::endl; }
    /* gradual degradation: probabilistic drop, loss ramps with depth into the window */
    for (auto &d : m_degrades) {
      if (rel >= d.start && rel < d.end) {
        double frac  = (rel - d.start) / (d.end - d.start);   /* 0..1 across the window */
        double depth = 1.0 - std::fabs(2.0*frac - 1.0);        /* triangular: peak at midpoint */
        double ploss = d.maxloss * depth;
        if (m_lastDepth < 0 || std::fabs(depth - m_lastDepth) > 0.1) {
          std::cout << "[wifi-outage] t=" << now << "s (rel " << rel << "s) WiFi degrading, loss="
                    << (int)(ploss*100) << "%" << std::endl;
          m_lastDepth = depth;
        }
        return m_rng->GetValue(0.0,1.0) < ploss;
      }
    }
    /* random bursty degradation (Gilbert-Elliott): flip good/bad ~every 0.5s */
    if (m_randBadloss > 0.0) {
      if (now - m_randLastFlip > 0.5) {
        m_randLastFlip = now;
        double r = m_rng->GetValue(0.0, 1.0);
        if (m_randBad) { if (r < 0.35) { m_randBad = false;
            std::cout << "[wifi-outage] t=" << now << "s random degrade END" << std::endl; } }
        else          { if (r < 0.12) { m_randBad = true;
            std::cout << "[wifi-outage] t=" << now << "s random degrade START (loss "
                      << (int)(m_randBadloss*100) << "%)" << std::endl; } }
      }
      if (m_randBad) return m_rng->GetValue(0.0,1.0) < m_randBadloss;
    }
    return false;
  }
  virtual void DoReset(void) { m_started = false; m_inOutage = false; }

  bool m_started;
  bool m_inOutage = false;
  double m_t0;
  double m_lastDepth = -1.0;
  double m_randBadloss = 0.0;
  bool   m_randBad = false;
  double m_randLastFlip = 0.0;
  std::vector<std::pair<double,double>> m_windows;
  std::vector<Deg> m_degrades;
  Ptr<UniformRandomVariable> m_rng;
};

NS_OBJECT_ENSURE_REGISTERED(RelativeOutageErrorModel);

int main(int argc, char *argv[]) {
  std::string delay, bandwidth, queue;
  std::string relOutages;   /* "start:end,start:end" relative to first packet (hard outage) */
  std::string degrade;      /* "start:end:maxloss" relative to first packet (gradual loss ramp) */
  std::string busy;         /* "start:end:rate" absolute sim-time: throttle WiFi (congestion) */
  double randDegrade = 0.0; /* random bursty degradation: BAD-state loss probability (0=off) */
  CommandLine cmd;
  cmd.AddValue("delay", "delay of the p2p link", delay);
  cmd.AddValue("bandwidth", "bandwidth of the p2p link", bandwidth);
  cmd.AddValue("queue", "queue size of the p2p link (in packets)", queue);
  cmd.AddValue("rel-outages", "WiFi hard-outage windows start:end,... (s after first packet)", relOutages);
  cmd.AddValue("degrade", "WiFi gradual degradation start:end:maxloss (s after first packet, loss 0..1)", degrade);
  cmd.AddValue("rand-degrade", "random bursty degradation, BAD-state loss prob 0..1 (0=off)", randDegrade);
  cmd.AddValue("busy", "WiFi congestion window start:end:rate (abs sim-time; throttle DataRate)", busy);
  cmd.Parse(argc, argv);

  NS_ABORT_MSG_IF(delay.length() == 0, "Missing parameter: delay");
  NS_ABORT_MSG_IF(bandwidth.length() == 0, "Missing parameter: bandwidth");
  NS_ABORT_MSG_IF(queue.length() == 0, "Missing parameter: queue");

  QuicNetworkSimulatorHelper sim;

  QuicPointToPointHelper p2p;
  p2p.SetDeviceAttribute("DataRate", StringValue(bandwidth));
  p2p.SetChannelAttribute("Delay", StringValue(delay));
  p2p.SetQueueSize(StringValue(queue + "p"));

  NetDeviceContainer devices = p2p.Install(sim.GetLeftNode(), sim.GetRightNode());

  /* WiFi congestion window: throttle DataRate to a low "busy" rate during [start,end], restore
   * to the original bandwidth afterward. Absolute sim-time. */
  if (!busy.empty()) {
    size_t c1 = busy.find(':'), c2 = busy.rfind(':');
    if (c1 != std::string::npos && c2 != c1) {
      double bstart = std::stod(busy.substr(0, c1));
      double bend   = std::stod(busy.substr(c1 + 1, c2 - c1 - 1));
      std::string brate = busy.substr(c2 + 1);
      std::cout << "[wifi-outage] WiFi BUSY window " << bstart << "s -> " << bend
                << "s at " << brate << " (orig " << bandwidth << ")" << std::endl;
      Simulator::Schedule(Seconds(bstart), &SetWifiBusy, devices.Get(0), devices.Get(1), brate, 1);
      Simulator::Schedule(Seconds(bend),   &SetWifiBusy, devices.Get(0), devices.Get(1), bandwidth, 0);
    }
  }

  /* Build one error model per direction, sharing the same windows. */
  Ptr<RelativeOutageErrorModel> emL = CreateObject<RelativeOutageErrorModel>();
  Ptr<RelativeOutageErrorModel> emR = CreateObject<RelativeOutageErrorModel>();
  if (!relOutages.empty()) {
    std::stringstream ss(relOutages);
    std::string win;
    while (std::getline(ss, win, ',')) {
      size_t colon = win.find(':');
      if (colon == std::string::npos) continue;
      double start = std::stod(win.substr(0, colon));
      double end   = std::stod(win.substr(colon + 1));
      std::cout << "[wifi-outage] window (rel to first pkt): " << start << "s -> " << end << "s" << std::endl;
      emL->AddWindow(start, end);
      emR->AddWindow(start, end);
    }
  }
  if (!degrade.empty()) {
    /* format start:end:maxloss */
    size_t c1 = degrade.find(':'), c2 = degrade.rfind(':');
    if (c1 != std::string::npos && c2 != c1) {
      double start   = std::stod(degrade.substr(0, c1));
      double end     = std::stod(degrade.substr(c1 + 1, c2 - c1 - 1));
      double maxloss = std::stod(degrade.substr(c2 + 1));
      std::cout << "[wifi-outage] gradual degrade (rel): " << start << "s -> " << end
                << "s, peak loss " << (int)(maxloss*100) << "%" << std::endl;
      emL->AddDegrade(start, end, maxloss);
      emR->AddDegrade(start, end, maxloss);
    }
  }
  if (randDegrade > 0.0) {
    std::cout << "[wifi-outage] RANDOM bursty degradation enabled, BAD-state loss "
              << (int)(randDegrade*100) << "%" << std::endl;
    emL->SetRandDegrade(randDegrade);
    emR->SetRandDegrade(randDegrade);
  }
  devices.Get(0)->SetAttribute("ReceiveErrorModel", PointerValue(emL));
  devices.Get(1)->SetAttribute("ReceiveErrorModel", PointerValue(emR));

  // Get the nodes and their IPv4 objects
  Ptr<Node> leftNode = sim.GetLeftNode();
  Ptr<Node> rightNode = sim.GetRightNode();
  Ptr<Ipv4> leftIpv4 = leftNode->GetObject<Ipv4>();
  Ptr<Ipv4> rightIpv4 = rightNode->GetObject<Ipv4>();

  uint32_t leftP2pIf = 2;
  uint32_t rightP2pIf = 2;

  Ptr<Ipv4ListRouting> leftListRouting = DynamicCast<Ipv4ListRouting>(leftIpv4->GetRoutingProtocol());
  Ptr<Ipv4ListRouting> rightListRouting = DynamicCast<Ipv4ListRouting>(rightIpv4->GetRoutingProtocol());

  if (leftListRouting && rightListRouting) {
    int16_t priority;
    Ptr<Ipv4StaticRouting> leftStaticRouting = DynamicCast<Ipv4StaticRouting>(
      leftListRouting->GetRoutingProtocol(0, priority));
    Ptr<Ipv4StaticRouting> rightStaticRouting = DynamicCast<Ipv4StaticRouting>(
      rightListRouting->GetRoutingProtocol(0, priority));

    if (leftStaticRouting && rightStaticRouting) {
      Ipv4Address leftIp = leftIpv4->GetAddress(1, 0).GetLocal();
      Ipv4Address leftP2pIp = leftIpv4->GetAddress(leftP2pIf, 0).GetLocal();
      Ipv4Address rightP2pIp = rightIpv4->GetAddress(rightP2pIf, 0).GetLocal();

      std::cout << "Left node IP: " << leftIp << std::endl;
      std::cout << "Left p2p IP: " << leftP2pIp << std::endl;
      std::cout << "Right p2p IP: " << rightP2pIp << std::endl;

      Ipv4Address simWifiIp("193.167.0.2");

      if (leftIp.Get() == simWifiIp.Get()) {
        leftStaticRouting->AddNetworkRouteTo(
          Ipv4Address("193.167.100.0"), Ipv4Mask("255.255.255.0"),
          rightP2pIp, leftP2pIf);
        rightStaticRouting->AddNetworkRouteTo(
          Ipv4Address("193.167.0.0"), Ipv4Mask("255.255.255.0"),
          leftP2pIp, rightP2pIf);
        std::cout << "[wifi-outage] Added static routes for WiFi path" << std::endl;
      } else {
        leftStaticRouting->AddNetworkRouteTo(
          Ipv4Address("193.167.6.0"), Ipv4Mask("255.255.255.0"),
          rightP2pIp, leftP2pIf);
        rightStaticRouting->AddNetworkRouteTo(
          Ipv4Address("193.167.4.0"), Ipv4Mask("255.255.255.0"),
          leftP2pIp, rightP2pIf);
        std::cout << "[wifi-outage] Added static routes for 4G path" << std::endl;
      }
    }
  }

  sim.Run(Seconds(36000));
}
