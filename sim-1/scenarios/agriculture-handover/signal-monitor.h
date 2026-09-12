/* -*- Mode:C++; c-file-style:"gnu"; indent-tabs-mode:nil; -*- */

#ifndef SIGNAL_MONITOR_H
#define SIGNAL_MONITOR_H

#include "ns3/object.h"
#include "ns3/nstime.h"
#include "ns3/output-stream-wrapper.h"
#include "ns3/random-variable-stream.h"
#include <fstream>

namespace ns3 {

/**
 * SignalMonitor - Tracks WiFi signal strength (RSSI) for LSTM training data
 * 
 * Simulates signal degradation as tractor moves away from WiFi AP
 * RSSI(d) = RSSI_0 - 10*n*log10(d/d_0)  (Path loss model)
 * 
 * Enhanced with:
 * - Dynamic random speed (0 to max speed, changes periodically)
 * - Realistic RSSI variation (shadow fading, multipath)
 */
class SignalMonitor : public Object
{
public:
  static TypeId GetTypeId (void);
  
  SignalMonitor ();
  virtual ~SignalMonitor ();
  
  // Configuration
  void SetRssiAt1Meter (double rssi);      // dBm (typically -30 to -40)
  void SetPathLossExponent (double n);      // 2.0 (free space) to 4.0 (obstructed)
  void SetMaxSpeed (double maxSpeedMps);    // m/s (maximum speed, actual speed varies 0 to max)
  void SetOutputFile (const std::string &filename);
  
  // Dynamic speed configuration
  void SetDynamicSpeedEnabled (bool enabled);
  void SetSpeedChangeInterval (double intervalSec);  // How often speed changes (default 5s)
  void SetSpeedChangeVariance (double varianceSec);  // Random variance in change interval
  
  // RSSI variation configuration
  void SetRssiVariationEnabled (bool enabled);
  void SetShadowFadingStdDev (double stdDevDb);      // Shadow fading std dev (default 3.0 dB)
  void SetMultipathVariation (double variationDb);   // Multipath variation (default 2.0 dB)
  
  // Get current RSSI at given distance
  double GetCurrentRssi (double distance) const;
  
  // Get current distance based on elapsed time with dynamic speed
  double GetCurrentDistance (void) const;
  
  // Check if signal is considered "weak" (below threshold)
  bool IsSignalWeak (double thresholdDbm = -80.0) const;
  
  // Start monitoring
  void Start (void);
  void Stop (void);
  
  // Data collection for LSTM training
  struct SignalSample {
    double timestamp;      // seconds
    double distance;       // meters from AP
    double rssi;           // dBm
    double rssiTrend;      // dB/s (rate of change)
    double packetLossRate; // 0-1
    double throughput;     // Mbps
    double currentSpeed;   // m/s (current actual speed)
    bool handoverOccurred; // 1 if handover happened
  };
  
  // Export training data in CSV format for LSTM
  void ExportTrainingData (const std::string &filename);
  
  // Callback for handover events
  void RecordHandover (void);
  
  // Get current speed
  double GetCurrentSpeed (void) const;
  
private:
  void DoMonitor (void);
  void UpdateDynamicSpeed (void);
  double CalculateRssiWithVariation (double baseRssi, double distance) const;
  
  // Configuration
  double m_rssiAt1Meter;        // dBm
  double m_pathLossExponent;    // n
  double m_maxSpeed;            // m/s (maximum speed)
  std::string m_outputFile;
  
  // Dynamic speed
  bool m_dynamicSpeedEnabled;
  double m_speedChangeInterval; // seconds (base interval)
  double m_speedChangeVariance; // seconds (random variance)
  double m_currentSpeed;        // Current actual speed (0 to m_maxSpeed)
  double m_nextSpeedChangeTime; // When to change speed next
  Ptr<UniformRandomVariable> m_speedRng;
  Ptr<UniformRandomVariable> m_intervalRng;
  
  // Distance tracking with variable speed
  double m_lastDistanceUpdateTime;  // Last time distance was updated
  double m_accumulatedDistance;     // Total distance covered
  
  // RSSI variation
  bool m_rssiVariationEnabled;
  double m_shadowFadingStdDev;    // dB
  double m_multipathVariation;    // dB
  mutable double m_lastShadowFading;  // For correlated fading
  Ptr<NormalRandomVariable> m_shadowRng;
  Ptr<UniformRandomVariable> m_multipathRng;
  
  // State
  bool m_running;
  double m_startTime;
  double m_lastRssi;
  double m_lastDistance;
  std::vector<SignalSample> m_samples;
  
  // Statistics for prediction features
  double m_packetsSent;
  double m_packetsLost;
  double m_bytesReceived;
  double m_lastThroughputCheck;
  
  std::ofstream m_csvFile;
};

} // namespace ns3

#endif // SIGNAL_MONITOR_H
