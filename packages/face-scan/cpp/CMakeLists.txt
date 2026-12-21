cmake_minimum_required(VERSION 3.22.1)
project(facescan_core CXX)

# Platform-independent core. Android links it into libfacescan.so through
# android/src/main/cpp/CMakeLists.txt; iOS will compile the same sources.
add_library(facescan_core STATIC src/core.cpp src/dsp.cpp src/pos.cpp)
target_include_directories(facescan_core PUBLIC include)
target_compile_features(facescan_core PUBLIC cxx_std_17)
target_compile_options(facescan_core PRIVATE -Wall -Wextra)
