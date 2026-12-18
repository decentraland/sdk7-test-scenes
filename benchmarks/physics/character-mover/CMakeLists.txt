cmake_minimum_required(VERSION 3.22)
project(character_mover_reference LANGUAGES C CXX)

set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
include(FetchContent)
FetchContent_Declare(box3d
  GIT_REPOSITORY https://github.com/erincatto/box3d.git
  GIT_TAG 8441b4a06d6d09dcfb0b0f704df4d847d1437b92
)
FetchContent_MakeAvailable(box3d)

if(NOT BOX3D_DOUBLE_PRECISION)
  add_executable(character-mover-reference box3d-reference.c)
  set_target_properties(character-mover-reference PROPERTIES C_STANDARD 17 C_STANDARD_REQUIRED YES)
  target_link_libraries(character-mover-reference PRIVATE box3d::box3d)
endif()

include(CTest)
if(BUILD_TESTING)
  if(NOT BOX3D_DOUBLE_PRECISION)
    add_executable(character-mover-scenarios box3d-scenarios.c)
    set_target_properties(character-mover-scenarios PROPERTIES C_STANDARD 17 C_STANDARD_REQUIRED YES)
    target_link_libraries(character-mover-scenarios PRIVATE box3d::box3d)
    add_test(NAME box3d-character-mover-scenarios COMMAND character-mover-scenarios)
  endif()

  add_executable(character-mover-geometry-scenarios box3d-geometry-scenarios.c)
  set_target_properties(character-mover-geometry-scenarios PROPERTIES C_STANDARD 17 C_STANDARD_REQUIRED YES)
  target_link_libraries(character-mover-geometry-scenarios PRIVATE box3d::box3d)
  add_test(NAME box3d-character-mover-geometry-scenarios COMMAND character-mover-geometry-scenarios)

  add_executable(character-mover-gameplay-scenarios box3d-gameplay-scenarios.c)
  set_target_properties(character-mover-gameplay-scenarios PROPERTIES C_STANDARD 17 C_STANDARD_REQUIRED YES)
  target_link_libraries(character-mover-gameplay-scenarios PRIVATE box3d::box3d)
  add_test(NAME box3d-character-mover-gameplay-scenarios COMMAND character-mover-gameplay-scenarios)

  set(BOX3D_LAB_SCENE_DIR "" CACHE PATH "Ground Navigation Lab checkout for the GLB collision fixture")
  if(NOT BOX3D_LAB_SCENE_DIR)
    foreach(lab IN ITEMS
      "${CMAKE_CURRENT_SOURCE_DIR}/../../../scenes/95,-11-ground-navigation"
      "${CMAKE_CURRENT_SOURCE_DIR}/../../../../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation"
    )
      if(EXISTS "${lab}/models/procedural-glb/ramp.glb" AND EXISTS "${lab}/tools/navmesh/glb-surfaces.mjs")
        set(BOX3D_LAB_SCENE_DIR "${lab}")
        break()
      endif()
    endforeach()
  endif()
  if(BOX3D_LAB_SCENE_DIR)
    find_program(BOX3D_NODE_EXECUTABLE NAMES node)
  endif()
  if(BOX3D_LAB_SCENE_DIR AND BOX3D_NODE_EXECUTABLE)
    add_test(NAME box3d-character-mover-glb-ramp COMMAND "${BOX3D_NODE_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/geometry-fixtures.mjs"
      "$<TARGET_FILE:character-mover-geometry-scenarios>" "${BOX3D_LAB_SCENE_DIR}"
    )
  elseif(NOT BOX3D_LAB_SCENE_DIR)
    message(STATUS "GLB collision fixture requires BOX3D_LAB_SCENE_DIR pointing to Ground Navigation Lab")
  else()
    message(STATUS "GLB collision fixture requires Node.js")
  endif()
endif()
