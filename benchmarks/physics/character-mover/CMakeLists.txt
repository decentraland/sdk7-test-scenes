cmake_minimum_required(VERSION 3.22)
project(character_mover_reference LANGUAGES C CXX)

set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
include(FetchContent)
FetchContent_Declare(box3d
  GIT_REPOSITORY https://github.com/erincatto/box3d.git
  GIT_TAG 8441b4a06d6d09dcfb0b0f704df4d847d1437b92
)
FetchContent_MakeAvailable(box3d)

add_executable(character-mover-reference box3d-reference.c)
set_target_properties(character-mover-reference PROPERTIES C_STANDARD 17 C_STANDARD_REQUIRED YES)
target_link_libraries(character-mover-reference PRIVATE box3d::box3d)

include(CTest)
if(BUILD_TESTING)
  add_executable(character-mover-scenarios box3d-scenarios.c)
  set_target_properties(character-mover-scenarios PROPERTIES C_STANDARD 17 C_STANDARD_REQUIRED YES)
  target_link_libraries(character-mover-scenarios PRIVATE box3d::box3d)
  add_test(NAME box3d-character-mover-scenarios COMMAND character-mover-scenarios)
endif()
