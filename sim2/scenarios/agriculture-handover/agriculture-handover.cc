/* -*- Mode:C++; c-file-style:"gnu"; indent-tabs-mode:nil; -*- */

/**
 * Agriculture Handover Scenario with Signal Monitoring
 * 
 * Simulates tractor moving from barn WiFi to field 4G coverage.
 * Uses signal strength (RSSI) monitoring for LSTM training data.
 * 
 * Training data is exported for LSTM prediction model.
 */

#include "ns3/string.h"
#include "../helper/quic-network-simulator-helper.h"
#include "../helper/quic-point-to-point-helper.h"
#include "ns3/core-module.h"
#include "ns3/error-model.h"
#include "ns3/internet-module.h"
#include "ns3/point-to-point-module.h"
#include "agriculture-error-model.h"
#include "signal-monitor.h"

using namespace ns3;
using namespace std;

NS_LOG_COMPONENT_DEFINE("AgricultureHandover");

// Global statistics
uint32_t g_handoverCount = 0;
Time g_lastHandoverTime;
double g_wifiRange = 500.0;  // meters
bool g_wifiActive = true;
Ptr<SignalMonitor> g_signalMonitor;

// Handover decision based on signal strength (reactive threshold)
void CheckSignalHandover(Ptr<AgricultureErrorModel> wifiEm, 
                         Ptr<AgricultureErrorModel> cellularEm,
                         double rssiThreshold) {
  double now = Simulator::Now().GetSeconds();
  
  if (!g_signalMonitor) {
    return;
  }
  
  double distance = g_signalMonitor->GetCurrentDistance();
  double rssi = g_signalMonitor->GetCurrentRssi(distance);
  
  // Reactive handover: switch when RSSI drops below threshold
  bool shouldWifiBeActive = (rssi > rssiThreshold);
  
  if (shouldWifiBeActive != g_wifiActive) {
    g_wifiActive = shouldWifiBeActive;
    wifiEm->SetLinkEnabled(g_wifiActive);
    
    if (!g_wifiActive) {
      g_handoverCount++;
      g_lastHandoverTime = Simulator::Now();
      g_signalMonitor->RecordHandover();
      NS_LOG_UNCOND("[" << now << "s] HANDOVER #" << g_handoverCount 
                    << ": WiFi -> 4G (RSSI=" << rssi << " dBm, distance=" 
                    << distance << "m)");
    } else {
      NS_LOG_UNCOND("[" << now << "s] WiFi RESTORED (RSSI=" << rssi 
                    << " dBm, distance=" << distance << "m)");
    }
  }
  
  // Schedule next check (every 100ms)
  Simulator::Schedule(Seconds(0.1), &CheckSignalHandover, 
                      wifiEm, cellularEm, rssiThreshold);
}

// Alternative: Time-based cutoff for comparison studies
void CheckTimeHandover(Ptr<AgricultureErrorModel> wifiEm, 
                       Ptr<AgricultureErrorModel> cellularEm,
                       double cutoffTime) {
  double now = Simulator::Now().GetSeconds();
  
  bool shouldWifiBeActive = (now < cutoffTime);
  
  if (shouldWifiBeActive != g_wifiActive) {
    g_wifiActive = shouldWifiBeActive;
    wifiEm->SetLinkEnabled(g_wifiActive);
    
    if (!g_wifiActive) {
      g_handoverCount++;
      g_lastHandoverTime = Simulator::Now();
      if (g_signalMonitor) {
        g_signalMonitor->RecordHandover();
      }
      NS_LOG_UNCOND("[" << now << "s] HANDOVER #" << g_handoverCount 
                    << ": WiFi -> 4G (time cutoff reached)");
    } else {
      NS_LOG_UNCOND("[" << now << "s] WiFi RESTORED");
    }
  }
  
  if (now < cutoffTime + 10.0) {
    Simulator::Schedule(Seconds(0.1), &CheckTimeHandover, 
                        wifiEm, cellularEm, cutoffTime);
  }
}

int main(int argc, char *argv[]) {
  // Default parameters
  string delay = "2ms";
  string bandwidth = "50Mbps";
  string queue = "100";
  string cellularBandwidth = "10Mbps";
  string cellularDelay = "50ms";
  
  // Handover configuration
  bool useSignalBased = true;        // true=signal-based, false=time-based
  double rssiThreshold = -85.0;       // dBm - handover when below this
  double cutoffTime = 100.0;          // seconds (for time-based mode)
  
  // Mobility parameters
  double maxSpeed = 10.0;             // m/s (maximum tractor speed, actual varies 0-max)
  double simulationTime = 300.0;      // 5 minutes
  
  // Dynamic speed parameters
  bool dynamicSpeed = true;           // Enable dynamic speed variation
  double speedChangeInterval = 5.0;   // Speed changes every ~5 seconds
  
  // RSSI variation parameters
  bool rssiVariation = true;          // Enable RSSI variation
  double shadowFading = 3.0;          // Shadow fading std dev (dB)
  double multipathVar = 2.0;          // Multipath variation (dB)
  
  // Signal monitoring
  double rssiAt1Meter = -35.0;        // dBm
  double pathLossExponent = 3.5;      // 2.0=free space, 4.0=obstructed
  string trainingDataFile = "/logs/lstm_training_data.csv";
  
  CommandLine cmd;
  cmd.AddValue("delay", "WiFi delay", delay);
  cmd.AddValue("bandwidth", "WiFi bandwidth", bandwidth);
  cmd.AddValue("queue", "queue size", queue);
  cmd.AddValue("cellular-bw", "4G bandwidth", cellularBandwidth);
  cmd.AddValue("cellular-delay", "4G delay", cellularDelay);
  cmd.AddValue("signal-based", "use signal-based handover", useSignalBased);
  cmd.AddValue("rssi-threshold", "RSSI threshold for handover (dBm)", rssiThreshold);
  cmd.AddValue("cutoff", "time until WiFi drops - time-based mode (s)", cutoffTime);
  cmd.AddValue("max-speed", "maximum tractor speed (m/s)", maxSpeed);
  cmd.AddValue("dynamic-speed", "enable dynamic speed variation", dynamicSpeed);
  cmd.AddValue("speed-interval", "speed change interval (s)", speedChangeInterval);
  cmd.AddValue("rssi-variation", "enable RSSI variation", rssiVariation);
  cmd.AddValue("shadow-fading", "shadow fading std dev (dB)", shadowFading);
  cmd.AddValue("multipath", "multipath variation (dB)", multipathVar);
  cmd.AddValue("sim-time", "simulation time (s)", simulationTime);
  cmd.AddValue("rssi-1m", "RSSI at 1 meter (dBm)", rssiAt1Meter);
  cmd.AddValue("path-loss", "path loss exponent", pathLossExponent);
  cmd.AddValue("output", "training data output file", trainingDataFile);
  cmd.Parse(argc, argv);
  
  NS_LOG_UNCOND("=== Agricultural QUIC Handover Simulation ===");
  NS_LOG_UNCOND("Mode: " << (useSignalBased ? "Signal-based" : "Time-based"));
  if (useSignalBased) {
    NS_LOG_UNCOND("RSSI threshold: " << rssiThreshold << " dBm");
  } else {
    NS_LOG_UNCOND("Time cutoff: " << cutoffTime << "s");
  }
  NS_LOG_UNCOND("WiFi: " << bandwidth << ", " << delay);
  NS_LOG_UNCOND("4G: " << cellularBandwidth << ", " << cellularDelay);
  NS_LOG_UNCOND("Max Speed: " << maxSpeed << " m/s (dynamic: " << (dynamicSpeed ? "enabled" : "disabled") << ")");
  NS_LOG_UNCOND("Speed change interval: " << speedChangeInterval << "s");
  NS_LOG_UNCOND("RSSI variation: " << (rssiVariation ? "enabled" : "disabled"));
  if (rssiVariation) {
    NS_LOG_UNCOND("  Shadow fading: " << shadowFading << " dB");
    NS_LOG_UNCOND("  Multipath: " << multipathVar << " dB");
  }
  NS_LOG_UNCOND("Path loss exponent: " << pathLossExponent);
  NS_LOG_UNCOND("Training data: " << trainingDataFile);
  NS_LOG_UNCOND("============================================");
  
  // Create signal monitor for training data collection
  g_signalMonitor = CreateObject<SignalMonitor>();
  g_signalMonitor->SetRssiAt1Meter(rssiAt1Meter);
  g_signalMonitor->SetPathLossExponent(pathLossExponent);
  g_signalMonitor->SetMaxSpeed(maxSpeed);
  g_signalMonitor->SetDynamicSpeedEnabled(dynamicSpeed);
  g_signalMonitor->SetSpeedChangeInterval(speedChangeInterval);
  g_signalMonitor->SetRssiVariationEnabled(rssiVariation);
  g_signalMonitor->SetShadowFadingStdDev(shadowFading);
  g_signalMonitor->SetMultipathVariation(multipathVar);
  g_signalMonitor->SetOutputFile(trainingDataFile);
  
  // Use quic27's helper for REAL QUIC integration
  QuicNetworkSimulatorHelper sim;
  
  // =========================================================================
  // DUAL NETWORK TOPOLOGY (WiFi + 4G)
  // =========================================================================
  
  // WiFi Link (high bandwidth, will degrade with distance)
  QuicPointToPointHelper wifiLink;
  wifiLink.SetDeviceAttribute("DataRate", StringValue(bandwidth));
  wifiLink.SetChannelAttribute("Delay", StringValue(delay));
  wifiLink.SetQueueSize(StringValue(queue + "p"));
  
  // 4G Link (lower bandwidth, always available)
  QuicPointToPointHelper cellularLink;
  cellularLink.SetDeviceAttribute("DataRate", StringValue(cellularBandwidth));
  cellularLink.SetChannelAttribute("Delay", StringValue(cellularDelay));
  cellularLink.SetQueueSize(StringValue(queue + "p"));
  
  // Install dual interfaces
  NetDeviceContainer wifiDevices = 
      wifiLink.Install(sim.GetLeftNode(), sim.GetRightNode());
  NetDeviceContainer cellularDevices = 
      cellularLink.Install(sim.GetLeftNode(), sim.GetRightNode());
  
  // =========================================================================
  // ERROR MODELS (for handover simulation)
  // =========================================================================
  
  // WiFi error model - signal strength based
  Ptr<AgricultureErrorModel> wifiEm = CreateObject<AgricultureErrorModel>();
  wifiEm->SetLinkEnabled(true);
  wifiDevices.Get(0)->SetAttribute("ReceiveErrorModel", PointerValue(wifiEm));
  wifiDevices.Get(1)->SetAttribute("ReceiveErrorModel", PointerValue(wifiEm));
  
  // 4G error model - always enabled
  Ptr<AgricultureErrorModel> cellularEm = CreateObject<AgricultureErrorModel>();
  cellularEm->SetLinkEnabled(true);
  cellularDevices.Get(0)->SetAttribute("ReceiveErrorModel", PointerValue(cellularEm));
  cellularDevices.Get(1)->SetAttribute("ReceiveErrorModel", PointerValue(cellularEm));
  
  // =========================================================================
  // START SIGNAL MONITORING AND HANDOVER CHECKING
  // =========================================================================
  
  // Start collecting training data
  g_signalMonitor->Start();
  
  // Start handover monitoring
  if (useSignalBased) {
    NS_LOG_UNCOND("Starting signal-based handover monitoring...");
    Simulator::Schedule(Seconds(1.0), &CheckSignalHandover, 
                        wifiEm, cellularEm, rssiThreshold);
  } else {
    NS_LOG_UNCOND("Starting time-based handover monitoring...");
    Simulator::Schedule(Seconds(1.0), &CheckTimeHandover, 
                        wifiEm, cellularEm, cutoffTime);
  }
  
  // Schedule stop of signal monitor
  Simulator::Schedule(Seconds(simulationTime - 1.0), &SignalMonitor::Stop, g_signalMonitor);
  
  NS_LOG_UNCOND("Starting simulation for " << simulationTime << " seconds...");
  sim.Run(Seconds(simulationTime));
  
  // Summary
  NS_LOG_UNCOND("=== Simulation Complete ===");
  NS_LOG_UNCOND("Total handovers: " << g_handoverCount);
  if (g_handoverCount > 0) {
    NS_LOG_UNCOND("Last handover at: " << g_lastHandoverTime.GetSeconds() << "s");
  }
  NS_LOG_UNCOND("Training data saved to: " << trainingDataFile);
  
  // Export additional copy of training data
  string exportFile = "/logs/lstm_training_export.csv";
  g_signalMonitor->ExportTrainingData(exportFile);
  NS_LOG_UNCOND("Training data also exported to: " << exportFile);
  
  Simulator::Destroy();
  return 0;
}
