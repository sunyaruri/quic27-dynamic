/* -*- Mode:C++; c-file-style:"gnu"; indent-tabs-mode:nil; -*- */

#include "signal-monitor.h"
#include "ns3/simulator.h"
#include "ns3/log.h"
#include "ns3/double.h"
#include "ns3/string.h"
#include <cmath>

namespace ns3 {

NS_LOG_COMPONENT_DEFINE ("SignalMonitor");

NS_OBJECT_ENSURE_REGISTERED (SignalMonitor);

TypeId
SignalMonitor::GetTypeId (void)
{
  static TypeId tid = TypeId ("ns3::SignalMonitor")
    .SetParent<Object> ()
    .SetGroupName ("Agriculture")
    .AddConstructor<SignalMonitor> ()
    .AddAttribute ("RssiAt1Meter",
                   "RSSI at 1 meter distance (dBm)",
                   DoubleValue (-35.0),
                   MakeDoubleAccessor (&SignalMonitor::m_rssiAt1Meter),
                   MakeDoubleChecker<double> (-100.0, -20.0))
    .AddAttribute ("PathLossExponent",
                   "Path loss exponent (2.0=free space, 4.0=obstructed)",
                   DoubleValue (3.5),
                   MakeDoubleAccessor (&SignalMonitor::m_pathLossExponent),
                   MakeDoubleChecker<double> (1.5, 6.0))
    .AddAttribute ("MaxSpeed",
                   "Maximum speed of mobile node (m/s)",
                   DoubleValue (10.0),
                   MakeDoubleAccessor (&SignalMonitor::m_maxSpeed),
                   MakeDoubleChecker<double> (0.1, 100.0))
  ;
  return tid;
}

SignalMonitor::SignalMonitor ()
  : m_rssiAt1Meter (-35.0),
    m_pathLossExponent (3.5),
    m_maxSpeed (10.0),
    m_dynamicSpeedEnabled (true),
    m_speedChangeInterval (5.0),
    m_speedChangeVariance (2.0),
    m_currentSpeed (0.0),
    m_nextSpeedChangeTime (0.0),
    m_lastDistanceUpdateTime (0.0),
    m_accumulatedDistance (0.0),
    m_rssiVariationEnabled (true),
    m_shadowFadingStdDev (3.0),
    m_multipathVariation (2.0),
    m_lastShadowFading (0.0),
    m_running (false),
    m_startTime (0.0),
    m_lastRssi (-35.0),
    m_lastDistance (0.0),
    m_packetsSent (0),
    m_packetsLost (0),
    m_bytesReceived (0),
    m_lastThroughputCheck (0.0)
{
  NS_LOG_FUNCTION (this);
  
  // Initialize random number generators
  m_speedRng = CreateObject<UniformRandomVariable> ();
  m_speedRng->SetAttribute ("Min", DoubleValue (0.0));
  m_speedRng->SetAttribute ("Max", DoubleValue (1.0));
  
  m_intervalRng = CreateObject<UniformRandomVariable> ();
  m_intervalRng->SetAttribute ("Min", DoubleValue (-1.0));
  m_intervalRng->SetAttribute ("Max", DoubleValue (1.0));
  
  m_shadowRng = CreateObject<NormalRandomVariable> ();
  m_shadowRng->SetAttribute ("Mean", DoubleValue (0.0));
  m_shadowRng->SetAttribute ("Variance", DoubleValue (1.0));
  
  m_multipathRng = CreateObject<UniformRandomVariable> ();
  m_multipathRng->SetAttribute ("Min", DoubleValue (-1.0));
  m_multipathRng->SetAttribute ("Max", DoubleValue (1.0));
}

SignalMonitor::~SignalMonitor ()
{
  NS_LOG_FUNCTION (this);
  if (m_csvFile.is_open ())
    {
      m_csvFile.close ();
    }
}

void
SignalMonitor::SetRssiAt1Meter (double rssi)
{
  m_rssiAt1Meter = rssi;
}

void
SignalMonitor::SetPathLossExponent (double n)
{
  m_pathLossExponent = n;
}

void
SignalMonitor::SetMaxSpeed (double maxSpeedMps)
{
  m_maxSpeed = maxSpeedMps;
}

void
SignalMonitor::SetOutputFile (const std::string &filename)
{
  m_outputFile = filename;
}

void
SignalMonitor::SetDynamicSpeedEnabled (bool enabled)
{
  m_dynamicSpeedEnabled = enabled;
}

void
SignalMonitor::SetSpeedChangeInterval (double intervalSec)
{
  m_speedChangeInterval = intervalSec;
}

void
SignalMonitor::SetSpeedChangeVariance (double varianceSec)
{
  m_speedChangeVariance = varianceSec;
}

void
SignalMonitor::SetRssiVariationEnabled (bool enabled)
{
  m_rssiVariationEnabled = enabled;
}

void
SignalMonitor::SetShadowFadingStdDev (double stdDevDb)
{
  m_shadowFadingStdDev = stdDevDb;
  m_shadowRng->SetAttribute ("Variance", DoubleValue (stdDevDb * stdDevDb));
}

void
SignalMonitor::SetMultipathVariation (double variationDb)
{
  m_multipathVariation = variationDb;
}

double
SignalMonitor::GetCurrentRssi (double distance) const
{
  // Log-distance path loss model
  // RSSI(d) = RSSI_0 - 10*n*log10(d)
  if (distance < 1.0)
    {
      distance = 1.0;  // Avoid log(0)
    }
  
  double baseRssi = m_rssiAt1Meter - 10.0 * m_pathLossExponent * std::log10 (distance);
  
  // Add realistic variation if enabled
  if (m_rssiVariationEnabled)
    {
      baseRssi = CalculateRssiWithVariation (baseRssi, distance);
    }
  
  return baseRssi;
}

double
SignalMonitor::CalculateRssiWithVariation (double baseRssi, double distance) const
{
  double variation = 0.0;
  double now = Simulator::Now ().GetSeconds ();
  
  // 1. Shadow fading (log-normal) - slow variation
  // Use correlated fading (70% previous value + 30% new value)
  double newShadow = m_shadowRng->GetValue ();
  m_lastShadowFading = 0.7 * m_lastShadowFading + 0.3 * newShadow;
  variation += m_lastShadowFading * m_shadowFadingStdDev;
  
  // 2. Multipath fading - fast small variation
  // Simulate with sine/cosine combination for realistic fluctuation
  double multipath = m_multipathRng->GetValue ();
  // Add frequency-dependent variation (more fluctuation at certain distances)
  double freqFactor = std::sin (now * 5.0 + distance * 0.1) * 0.5 + 0.5;
  variation += multipath * m_multipathVariation * (0.5 + 0.5 * freqFactor);
  
  // 3. Distance-dependent variation (more variance at longer distances)
  double distanceFactor = std::min (distance / 500.0, 1.0);  // Max at 500m
  variation += m_multipathRng->GetValue () * 2.0 * distanceFactor;
  
  return baseRssi + variation;
}

double
SignalMonitor::GetCurrentDistance (void) const
{
  // Return accumulated distance (updated with actual speed changes)
  return m_accumulatedDistance;
}

double
SignalMonitor::GetCurrentSpeed (void) const
{
  return m_currentSpeed;
}

void
SignalMonitor::UpdateDynamicSpeed (void)
{
  double now = Simulator::Now ().GetSeconds ();
  
  // Update accumulated distance based on current speed
  double timeDelta = now - m_lastDistanceUpdateTime;
  if (timeDelta > 0)
    {
      m_accumulatedDistance += m_currentSpeed * timeDelta;
      m_lastDistanceUpdateTime = now;
    }
  
  // Check if it's time to change speed
  if (now >= m_nextSpeedChangeTime)
    {
      // Pick a new random speed between 0 and max speed
      double newSpeed = m_speedRng->GetValue () * m_maxSpeed;
      m_currentSpeed = newSpeed;
      
      // Schedule next speed change with random variance
      double variance = m_intervalRng->GetValue () * m_speedChangeVariance;
      double nextInterval = std::max (1.0, m_speedChangeInterval + variance);
      m_nextSpeedChangeTime = now + nextInterval;
      
      NS_LOG_INFO ("[Speed Change] Time=" << now << "s, New Speed=" << newSpeed 
                   << " m/s, Next change at " << m_nextSpeedChangeTime << "s");
    }
  
  // Schedule next speed update check (every 100ms for smooth distance tracking)
  Simulator::Schedule (Seconds (0.1), &SignalMonitor::UpdateDynamicSpeed, this);
}

bool
SignalMonitor::IsSignalWeak (double thresholdDbm) const
{
  double distance = GetCurrentDistance ();
  double rssi = GetCurrentRssi (distance);
  return rssi < thresholdDbm;
}

void
SignalMonitor::Start (void)
{
  NS_LOG_FUNCTION (this);
  
  m_running = true;
  m_startTime = Simulator::Now ().GetSeconds ();
  m_lastDistanceUpdateTime = m_startTime;
  m_accumulatedDistance = 0.0;
  
  // Initialize with a random speed
  m_currentSpeed = m_speedRng->GetValue () * m_maxSpeed;
  m_nextSpeedChangeTime = m_startTime + m_speedChangeInterval;
  
  // Open CSV file for training data
  if (!m_outputFile.empty ())
    {
      m_csvFile.open (m_outputFile.c_str ());
      // CSV header for LSTM training
      m_csvFile << "timestamp,distance,rssi,rssi_trend,packet_loss_rate,throughput,current_speed,handover" << std::endl;
      NS_LOG_INFO ("SignalMonitor: Writing training data to " << m_outputFile);
    }
  
  // Start dynamic speed updates if enabled
  if (m_dynamicSpeedEnabled)
    {
      Simulator::Schedule (Seconds (0.1), &SignalMonitor::UpdateDynamicSpeed, this);
    }
  
  // Schedule first measurement (every 100ms for high-resolution data)
  Simulator::Schedule (Seconds (0.1), &SignalMonitor::DoMonitor, this);
  
  NS_LOG_INFO ("SignalMonitor started at " << m_startTime << "s, initial speed=" << m_currentSpeed << " m/s");
}

void
SignalMonitor::Stop (void)
{
  NS_LOG_FUNCTION (this);
  m_running = false;
  
  if (m_csvFile.is_open ())
    {
      m_csvFile.close ();
    }
  
  NS_LOG_INFO ("SignalMonitor stopped. Total distance=" << m_accumulatedDistance 
               << "m, samples=" << m_samples.size ());
}

void
SignalMonitor::DoMonitor (void)
{
  if (!m_running)
    {
      return;
    }
  
  double now = Simulator::Now ().GetSeconds ();
  double distance = GetCurrentDistance ();
  double rssi = GetCurrentRssi (distance);
  
  // Calculate RSSI trend (rate of change in dB/s)
  double timeDelta = 0.1;  // measurement interval
  double rssiTrend = (rssi - m_lastRssi) / timeDelta;
  
  // Calculate packet loss rate based on signal quality
  double plr = 0.0;
  if (m_packetsSent > 0)
    {
      plr = m_packetsLost / m_packetsSent;
    }
  // Add distance-based loss (packets lost when signal is very weak)
  if (rssi < -85.0)
    {
      plr += 0.3;  // 30% additional loss at edge
    }
  if (rssi < -90.0)
    {
      plr += 0.5;  // 50% more at very edge
    }
  plr = std::min (plr, 1.0);
  
  // Estimate throughput based on signal quality
  // Simplified: max 50 Mbps at good signal, drops as signal degrades
  double throughput = 50.0 * (1.0 / (1.0 + std::exp (-(rssi + 70.0) / 5.0)));
  
  // Create sample
  SignalSample sample;
  sample.timestamp = now;
  sample.distance = distance;
  sample.rssi = rssi;
  sample.rssiTrend = rssiTrend;
  sample.packetLossRate = plr;
  sample.throughput = throughput;
  sample.currentSpeed = m_currentSpeed;
  sample.handoverOccurred = false;  // Set by RecordHandover()
  
  m_samples.push_back (sample);
  
  // Write to CSV
  if (m_csvFile.is_open ())
    {
      m_csvFile << now << ","
                << distance << ","
                << rssi << ","
                << rssiTrend << ","
                << plr << ","
                << throughput << ","
                << m_currentSpeed << ","
                << "0" << std::endl;
    }
  
  // Log significant events
  static bool warnedWeak = false;
  static bool warnedCritical = false;
  
  if (rssi < -80.0 && !warnedWeak)
    {
      NS_LOG_INFO ("[" << now << "s] SIGNAL WARNING: RSSI=" << rssi 
                   << " dBm at distance=" << distance << "m, speed=" << m_currentSpeed << "m/s");
      warnedWeak = true;
    }
  
  if (rssi < -90.0 && !warnedCritical)
    {
      NS_LOG_INFO ("[" << now << "s] SIGNAL CRITICAL: RSSI=" << rssi 
                   << " dBm at distance=" << distance << "m, speed=" << m_currentSpeed << "m/s");
      warnedCritical = true;
    }
  
  // Update state
  m_lastRssi = rssi;
  m_lastDistance = distance;
  
  // Schedule next measurement
  Simulator::Schedule (Seconds (0.1), &SignalMonitor::DoMonitor, this);
}

void
SignalMonitor::RecordHandover (void)
{
  if (!m_samples.empty ())
    {
      // Mark the last sample as handover point
      m_samples.back ().handoverOccurred = true;
      
      // Rewrite last CSV line with handover=1
      if (m_csvFile.is_open ())
        {
          m_csvFile << "# HANDOVER OCCURRED at t=" << Simulator::Now ().GetSeconds () 
                    << "s, distance=" << m_accumulatedDistance << "m" << std::endl;
        }
    }
  
  NS_LOG_INFO ("[" << Simulator::Now ().GetSeconds () << "s] HANDOVER RECORDED at distance=" 
               << m_accumulatedDistance << "m");
}

void
SignalMonitor::ExportTrainingData (const std::string &filename)
{
  std::ofstream file (filename.c_str ());
  
  // Write header with feature descriptions for LSTM
  file << "# LSTM Training Data for WiFi Handover Prediction" << std::endl;
  file << "# Features: timestamp, distance(m), rssi(dBm), rssi_trend(dB/s), "
       << "packet_loss_rate, throughput(Mbps), current_speed(m/s), handover_label" << std::endl;
  file << "timestamp,distance,rssi,rssi_trend,packet_loss_rate,throughput,current_speed,handover" << std::endl;
  
  for (std::vector<SignalSample>::const_iterator it = m_samples.begin (); 
       it != m_samples.end (); ++it)
    {
      file << it->timestamp << ","
           << it->distance << ","
           << it->rssi << ","
           << it->rssiTrend << ","
           << it->packetLossRate << ","
           << it->throughput << ","
           << it->currentSpeed << ","
           << (it->handoverOccurred ? 1 : 0) << std::endl;
    }
  
  file.close ();
  NS_LOG_INFO ("Exported " << m_samples.size () << " samples to " << filename);
}

} // namespace ns3
