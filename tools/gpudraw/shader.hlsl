// The shaders of gpudraw for Direct3D 11: positions in pixels, from the top left of the target.
cbuffer Target : register(b0) { float2 size; float2 unused; };
struct In { float2 position : POSITION; float2 uv : TEXCOORD0; float4 color : COLOR; float2 local : TEXCOORD1; float4 shape : TEXCOORD2; float soft : TEXCOORD3; };
struct Out { float4 position : SV_Position; float2 uv : TEXCOORD0; float4 color : COLOR; float2 local : TEXCOORD1; float4 shape : TEXCOORD2; float soft : TEXCOORD3; };
Out vertex_main(In i) {
    Out o;
    o.position = float4(i.position.x / size.x * 2.0 - 1.0, 1.0 - i.position.y / size.y * 2.0, 0.0, 1.0);
    o.uv = i.uv; o.color = i.color; o.local = i.local; o.shape = i.shape; o.soft = i.soft;
    return o;
}
Texture2D image : register(t0);
SamplerState taken : register(s0);
float4 pixel_main(Out i) : SV_Target {
    float4 c = i.color * image.Sample(taken, i.uv);
    if (i.shape.z >= 0.0) {
        float2 q = abs(i.local) - i.shape.xy + i.shape.z;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - i.shape.z;
        if (i.shape.w > 0.0) { d = abs(d + i.shape.w * 0.5) - i.shape.w * 0.5; }
        c.a *= i.soft > 0.0 ? 1.0 - smoothstep(-i.soft, i.soft, d) : saturate(0.5 - d);
    }
    return c;
}
