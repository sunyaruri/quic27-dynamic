cmake_minimum_required(VERSION 3.13)
project(agri_picoquic C)
set(CMAKE_C_STANDARD 11)

# Paths to dependencies (set by build_local.sh / Dockerfile, or pass -D...).
#   PICOQUIC_ROOT : built picoquic checkout (has libpicoquic-core.a, picoquic/ headers)
#   PICOTLS_ROOT  : built picotls checkout  (has libpicotls-*.a, include/)
#   ORT_ROOT      : ONNX Runtime C lib      (has lib/libonnxruntime.so, include/)
if(NOT DEFINED PICOQUIC_ROOT)
  message(FATAL_ERROR "set -DPICOQUIC_ROOT=/path/to/picoquic")
endif()
if(NOT DEFINED PICOTLS_ROOT)
  set(PICOTLS_ROOT "${PICOQUIC_ROOT}/../picotls")
endif()
if(NOT DEFINED ORT_ROOT)
  set(ORT_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../picoquic-lstm/onnxruntime")
endif()

set(PQ_INC ${PICOQUIC_ROOT}/picoquic ${PICOQUIC_ROOT}/loglib ${PICOTLS_ROOT}/include)
# picoquic + picotls static libs, grouped to resolve cross-references
set(PQ_LIBS
  -Wl,--start-group
  ${PICOQUIC_ROOT}/libpicoquic-core.a ${PICOQUIC_ROOT}/libpicoquic-log.a
  ${PICOTLS_ROOT}/libpicotls-openssl.a ${PICOTLS_ROOT}/libpicotls-fusion.a
  ${PICOTLS_ROOT}/libpicotls-core.a ${PICOTLS_ROOT}/libpicotls-minicrypto.a
  -Wl,--end-group
  ssl crypto pthread m)

# --- server: agri_gateway (no ML) ---
add_executable(agri_gateway agri_gateway.c)
target_include_directories(agri_gateway PRIVATE ${PQ_INC})
target_link_libraries(agri_gateway PRIVATE ${PQ_LIBS})

# --- client: agri_sensor (mobility + LSTM + multipath) ---
add_library(lstm_predictor STATIC ../picoquic-lstm/lstm_predictor.c)
target_include_directories(lstm_predictor PUBLIC ../picoquic-lstm ${ORT_ROOT}/include)

add_executable(agri_sensor agri_sensor.c)
target_include_directories(agri_sensor PRIVATE ${PQ_INC} ../picoquic-lstm ${ORT_ROOT}/include)
target_link_directories(agri_sensor PRIVATE ${ORT_ROOT}/lib)
target_link_libraries(agri_sensor PRIVATE lstm_predictor ${PQ_LIBS} onnxruntime)
