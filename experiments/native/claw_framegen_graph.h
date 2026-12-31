#pragma once
#include "claw_framegen.h"
#include "imgui.h"
#include <algorithm>
#include <cstdio>

namespace claw_framegen {
inline void log_graph(const Snapshot& frames) {
    if (std::getenv("CLAW_METRICS_VERIFY") && ImGui::GetFrameCount() % 60 == 0) {
        std::fprintf(stderr, "CLAW_FRAMEGEN_GRAPH game=%.1f fg=%.1f output=%.1f game_points=%zu output_points=%zu generated_points=%zu\n",
                     frames.game_fps, frames.generated_fps, frames.output_fps,
                     frames.game_graph.size(), frames.output_graph.size(), frames.generated_graph.size());
    }
}
inline void paint_graph(ImDrawList* draw, ImVec2 origin, ImVec2 size,
                        const Snapshot& frames, ImU32 color, ImU32 /*legacy_game_color*/, float output_scale=1.f) {
    log_graph(frames);
    if (size.x < output_scale || size.y < output_scale) return;
    const ImVec2 end(origin.x + size.x, origin.y + size.y);
    draw->PushClipRect(origin, end, true);
    if (frames.generated_graph.empty()) {
        const auto text = "--";
        const float font = std::min(16.f*output_scale,size.y);
        draw->AddText(ImGui::GetFont(),font,ImVec2(origin.x+std::max(0.f,(size.x-font)*.5f),
                     origin.y+std::max(0.f,(size.y-font)*.5f)),color,text);
    } else {
        const auto& series = frames.generated_graph;
        float ceiling = 16.7f;
        for (const auto& point : series) ceiling = std::max(ceiling, point.ms);
        std::vector<ImVec2> vertices;
        const size_t count=std::min<size_t>(120,series.size());
        vertices.reserve(count);
        for (size_t i=0;i<count;++i) {
            const auto& point=series[series.size()-count+i];
            const float fraction=count==1?.5f:float(i)/float(count-1);
            vertices.emplace_back(origin.x+size.x*fraction,end.y-size.y*point.ms/ceiling);
        }
        if (vertices.size()>1) draw->AddPolyline(vertices.data(),int(vertices.size()),color,0,1.5f*output_scale);
        else draw->AddCircleFilled(vertices.front(),1.2f*output_scale,color);
    }
    draw->PopClipRect();
}
}
