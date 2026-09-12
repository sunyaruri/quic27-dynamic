cmake_minimum_required(VERSION 3.13)
project(picoquic_lstm C)
set(CMAKE_C_STANDARD 11)

# Point to the ONNX Runtime C lib (set by build.sh, or pass -DORT_ROOT=/path).
if(NOT DEFINED ORT_ROOT)
  set(ORT_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/onnxruntime")
endif()

add_library(lstm_predictor STATIC lstm_predictor.c)
target_include_directories(lstm_predictor PUBLIC
  "${CMAKE_CURRENT_SOURCE_DIR}" "${ORT_ROOT}/include")
target_link_directories(lstm_predictor PUBLIC "${ORT_ROOT}/lib")
target_link_libraries(lstm_predictor PUBLIC onnxruntime m)

add_executable(test_predictor test_predictor.c)
target_link_libraries(test_predictor PRIVATE lstm_predictor)

# When integrating into picoquic, link `lstm_predictor` into the picoquic client target
# and add scheduler_hook.c's lstm_choose_path() call into the send path.
