#!/bin/sh
# Compiles the shaders of gpudraw for Vulkan into the SPIR-V that lib/gpudraw.flg embeds.
#   tools/gpudraw/compile.sh path/to/glslang
cd "$(dirname "$0")"
"$1" -V --quiet shader.vert -o ../../lib/gpudraw_vertex.spv && "$1" -V --quiet shader.frag -o ../../lib/gpudraw_fragment.spv
