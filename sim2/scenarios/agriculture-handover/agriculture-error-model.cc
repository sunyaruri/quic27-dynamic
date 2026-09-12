#include "agriculture-error-model.h"

#include "ns3/log.h"

NS_LOG_COMPONENT_DEFINE("AgricultureErrorModel");

NS_OBJECT_ENSURE_REGISTERED(AgricultureErrorModel);

TypeId AgricultureErrorModel::GetTypeId(void) {
  static TypeId tid = TypeId("AgricultureErrorModel")
    .SetParent<ErrorModel>()
    .AddConstructor<AgricultureErrorModel>();
  return tid;
}

AgricultureErrorModel::AgricultureErrorModel() 
    : m_linkEnabled(true) {
}

void AgricultureErrorModel::SetLinkEnabled(bool enabled) {
  if (m_linkEnabled != enabled) {
    m_linkEnabled = enabled;
    NS_LOG_INFO("Link state changed: " << (enabled ? "ENABLED" : "DISABLED"));
  }
}

bool AgricultureErrorModel::IsLinkEnabled() const {
  return m_linkEnabled;
}

bool AgricultureErrorModel::DoCorrupt(Ptr<Packet> p) {
  // If link is disabled (out of range), drop all packets
  return !m_linkEnabled;
}

void AgricultureErrorModel::DoReset(void) {
  m_linkEnabled = true;
}
