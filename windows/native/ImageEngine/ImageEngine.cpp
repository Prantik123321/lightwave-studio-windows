// LightWave Studio - ImageEngine (native C++)
// Phase 1 exports: version query + exposure/contrast/saturation adjustment on RGBA8 buffers.
// The maths is intentionally identical to LightWave.Core ImageEngine.AdjustManaged (CI verifies parity).
#include <algorithm>
#include <cmath>
#include <cstdint>

#if defined(_WIN32)
#define LW_API extern "C" __declspec(dllexport)
#else
#define LW_API extern "C" __attribute__((visibility("default")))
#endif

namespace {
inline float clamp01(float v) { return v < 0.f ? 0.f : (v > 1.f ? 1.f : v); }
}

LW_API const char* lw_engine_version() { return "LightWave ImageEngine 0.1.0 (native)"; }

// Returns 0 on success, non-zero on invalid arguments.
LW_API int lw_image_adjust(uint8_t* rgba, int width, int height, float exposure_ev, float contrast, float saturation) {
    if (!rgba || width <= 0 || height <= 0) return 1;
    const float ex = std::pow(2.f, exposure_ev);
    const float k = 1.f + contrast / 100.f;
    const float s = 1.f + saturation / 100.f;
    const int64_t n = static_cast<int64_t>(width) * height * 4;

#ifdef _OPENMP
    #pragma omp parallel for schedule(static)
#endif
    for (int64_t i = 0; i < n; i += 4) {
        float r = clamp01(rgba[i] / 255.f * ex);
        float g = clamp01(rgba[i + 1] / 255.f * ex);
        float b = clamp01(rgba[i + 2] / 255.f * ex);
        r = clamp01((r - .5f) * k + .5f);
        g = clamp01((g - .5f) * k + .5f);
        b = clamp01((b - .5f) * k + .5f);
        const float l = 0.2126f * r + 0.7152f * g + 0.0722f * b;
        r = clamp01(l + (r - l) * s);
        g = clamp01(l + (g - l) * s);
        b = clamp01(l + (b - l) * s);
        rgba[i]     = static_cast<uint8_t>(r * 255.f + .5f);
        rgba[i + 1] = static_cast<uint8_t>(g * 255.f + .5f);
        rgba[i + 2] = static_cast<uint8_t>(b * 255.f + .5f);
    }
    return 0;
}
