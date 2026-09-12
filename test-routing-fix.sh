#!/bin/bash
#
# Test script that patches simple-p2p to add proper routing
#

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "=============================================="
echo "Routing Fix Test"
echo "=============================================="

# Create fixed simple-p2p scenario
cat > sim/scenarios/simple-p2p/simple-p2p.cc << 'EOF'
#include "ns3/core-module.h"
#include "ns3/internet-module.h"
#include "ns3/point-to-point-module.h"
#include "../helper/quic-network-simulator-helper.h"
#include "../helper/quic-point-to-point-helper.h"

using namespace ns3;

NS_LOG_COMPONENT_DEFINE("ns3 simulator");

int main(int argc, char *argv[]) {
  std::string delay, bandwidth, queue;
  CommandLine cmd;
  cmd.AddValue("delay", "delay of the p2p link", delay);
  cmd.AddValue("bandwidth", "bandwidth of the p2p link", bandwidth);
  cmd.AddValue("queue", "queue size of the p2p link (in packets)", queue);
  cmd.Parse (argc, argv);

  NS_ABORT_MSG_IF(delay.length() == 0, "Missing parameter: delay");
  NS_ABORT_MSG_IF(bandwidth.length() == 0, "Missing parameter: bandwidth");
  NS_ABORT_MSG_IF(queue.length() == 0, "Missing parameter: queue");

  QuicNetworkSimulatorHelper sim;

  // Stick in the point-to-point line between the sides.
  QuicPointToPointHelper p2p;
  p2p.SetDeviceAttribute("DataRate", StringValue(bandwidth));
  p2p.SetChannelAttribute("Delay", StringValue(delay));
  p2p.SetQueueSize(StringValue(queue + "p"));

  NetDeviceContainer devices = p2p.Install(sim.GetLeftNode(), sim.GetRightNode());

  // Get the nodes and their IPv4 objects
  Ptr<Node> leftNode = sim.GetLeftNode();
  Ptr<Node> rightNode = sim.GetRightNode();
  Ptr<Ipv4> leftIpv4 = leftNode->GetObject<Ipv4>();
  Ptr<Ipv4> rightIpv4 = rightNode->GetObject<Ipv4>();

  // After p2p install, the p2p interface is index 2
  // Interface 0 = loopback, 1 = eth (EmuFdNetDevice), 2 = p2p
  uint32_t leftP2pIf = 2;
  uint32_t rightP2pIf = 2;

  // Get the list routing protocols
  Ptr<Ipv4ListRouting> leftListRouting = DynamicCast<Ipv4ListRouting>(leftIpv4->GetRoutingProtocol());
  Ptr<Ipv4ListRouting> rightListRouting = DynamicCast<Ipv4ListRouting>(rightIpv4->GetRoutingProtocol());
  
  if (leftListRouting && rightListRouting) {
    // Get the static routing protocol (priority 0)
    int16_t priority;
    Ptr<Ipv4StaticRouting> leftStaticRouting = DynamicCast<Ipv4StaticRouting>(
      leftListRouting->GetRoutingProtocol(0, priority));
    Ptr<Ipv4StaticRouting> rightStaticRouting = DynamicCast<Ipv4StaticRouting>(
      rightListRouting->GetRoutingProtocol(0, priority));
    
    if (leftStaticRouting && rightStaticRouting) {
      // Get left node's eth0 IP to determine which simulator we're in
      Ipv4Address leftIp = leftIpv4->GetAddress(1, 0).GetLocal();
      Ipv4Address leftMask = leftIpv4->GetAddress(1, 0).GetMask();
      
      // Get p2p interface addresses
      Ipv4Address leftP2pIp = leftIpv4->GetAddress(leftP2pIf, 0).GetLocal();
      Ipv4Address rightP2pIp = rightIpv4->GetAddress(rightP2pIf, 0).GetLocal();
      
      std::cout << "Left node IP: " << leftIp << "/" << leftMask << std::endl;
      std::cout << "Left p2p IP: " << leftP2pIp << std::endl;
      std::cout << "Right p2p IP: " << rightP2pIp << std::endl;

      // Check if this is sim (WiFi: 193.167.0.x) or sim-1 (4G: 193.167.4.x)
      Ipv4Address simWifiIp("193.167.0.2");
      
      if (leftIp.Get() == simWifiIp.Get()) {
        // This is sim (WiFi)
        // Left node (193.167.0.2) needs route to 193.167.100.0/24 via p2p
        // The p2p network is 193.167.50.0/24
        // Right node's p2p address is the gateway
        leftStaticRouting->AddNetworkRouteTo(
          Ipv4Address("193.167.100.0"), Ipv4Mask("255.255.255.0"),
          rightP2pIp, leftP2pIf);
        
        // Right node (193.167.100.2) needs route to 193.167.0.0/24 via p2p
        rightStaticRouting->AddNetworkRouteTo(
          Ipv4Address("193.167.0.0"), Ipv4Mask("255.255.255.0"),
          leftP2pIp, rightP2pIf);
          
        std::cout << "[sim] Added static routes for WiFi path:" << std::endl;
        std::cout << "      193.167.0.0/24 <-> 193.167.100.0/24 via p2p" << std::endl;
      } else {
        // This is sim-1 (4G)
        // Left node (193.167.4.2) needs route to 193.167.6.0/24 via p2p
        leftStaticRouting->AddNetworkRouteTo(
          Ipv4Address("193.167.6.0"), Ipv4Mask("255.255.255.0"),
          rightP2pIp, leftP2pIf);
        
        // Right node (193.167.6.2) needs route to 193.167.4.0/24 via p2p
        rightStaticRouting->AddNetworkRouteTo(
          Ipv4Address("193.167.4.0"), Ipv4Mask("255.255.255.0"),
          leftP2pIp, rightP2pIf);
          
        std::cout << "[sim-1] Added static routes for 4G path:" << std::endl;
        std::cout << "        193.167.4.0/24 <-> 193.167.6.0/24 via p2p" << std::endl;
      }
    }
  }

  sim.Run(Seconds(36000));
}
EOF

# Copy to sim-1 as well
cp sim/scenarios/simple-p2p/simple-p2p.cc sim-1/scenarios/simple-p2p/simple-p2p.cc

echo "Patched simple-p2p.cc in both sim and sim-1"
echo ""
echo "Now rebuilding Docker images..."

# Rebuild images
export CLIENT="agri-sensor"
export SERVER="agri-gateway"

docker compose build sim sim-1 2>&1 | tail -10

echo ""
echo -e "${GREEN}Rebuild complete!${NC}"
echo ""
echo "Now you can run the test:"
echo "  ./test-agriculture-dualpath.sh"
