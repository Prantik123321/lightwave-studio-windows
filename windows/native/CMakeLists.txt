cmake_minimum_required(VERSION 3.20)
project(LightWaveNative LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
# Static MSVC runtime: no vcruntime140.dll dependency -> "no missing DLL" on clean machines.
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded")
set(CMAKE_RUNTIME_OUTPUT_DIRECTORY "${CMAKE_SOURCE_DIR}/bin")
set(CMAKE_LIBRARY_OUTPUT_DIRECTORY "${CMAKE_SOURCE_DIR}/bin")
foreach(cfg RELEASE DEBUG)
  set(CMAKE_RUNTIME_OUTPUT_DIRECTORY_${cfg} "${CMAKE_SOURCE_DIR}/bin")
  set(CMAKE_LIBRARY_OUTPUT_DIRECTORY_${cfg} "${CMAKE_SOURCE_DIR}/bin")
endforeach()

# OpenMP is OFF by default: MSVC's /openmp links vcomp140.dll (a redistributable) which would break the
# "no missing DLL on a clean PC" guarantee. Enable only for local experiments: -DLW_OPENMP=ON
option(LW_OPENMP "Use OpenMP in native engines" OFF)
if(LW_OPENMP)
  find_package(OpenMP REQUIRED)
endif()

add_library(ImageEngine SHARED ImageEngine/ImageEngine.cpp)
set_target_properties(ImageEngine PROPERTIES PREFIX "")
if(LW_OPENMP AND OpenMP_CXX_FOUND)
  target_link_libraries(ImageEngine PRIVATE OpenMP::OpenMP_CXX)
endif()

# VideoEngine / GraphicsEngine / OpenCV-backed modules are added in Phases 4-6.
# They are intentionally not stubbed: the packaging verifier only requires DLLs that really exist.
