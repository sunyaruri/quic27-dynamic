#ifndef AGRICULTURE_ERROR_MODEL_H
#define AGRICULTURE_ERROR_MODEL_H

#include "ns3/error-model.h"

using namespace ns3;

/**
 * Agriculture Error Model
 * 
 * Simulates WiFi range limitation by dropping all packets when link is "out of range".
 * Used to simulate handover from WiFi to 4G when tractor leaves barn area.
 */

class AgricultureErrorModel : public ErrorModel {
public:
  static TypeId GetTypeId(void);
  AgricultureErrorModel();
  
  // Enable or disable the link (simulates in/out of range)
  void SetLinkEnabled(bool enabled);
  bool IsLinkEnabled() const;

private:
  virtual bool DoCorrupt(Ptr<Packet> p);
  virtual void DoReset(void);
  bool m_linkEnabled;
};

#endif /* AGRICULTURE_ERROR_MODEL_H */
