cmake_minimum_required(VERSION 3.22.1)
project(facescan CXX)

# The shared C++ core lives at packages/face-scan/cpp.
add_subdirectory(${CMAKE_CURRENT_SOURCE_DIR}/../../../../cpp
                 ${CMAKE_CURRENT_BINARY_DIR}/facescan_core)

# libfacescan.so = JNI glue + core. Loaded by FaceScanCore.kt.
add_library(facescan SHARED facescan_jni.cpp)
target_compile_options(facescan PRIVATE -Wall -Wextra)
target_link_libraries(facescan facescan_core log)
