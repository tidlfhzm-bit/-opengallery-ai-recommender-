/**
 * Vercel Serverless Function
 * /api/analyze.js에 배치하면 자동으로 배포됨
 */

const Anthropic = require("@anthropic-ai/sdk");

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

module.exports = async (req, res) => {
  // CORS 헤더 설정
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,PATCH,DELETE,POST,PUT");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { imageData, artistName } = req.body;

    if (!imageData) {
      return res.status(400).json({ error: "Image data is required" });
    }

    // Base64 정제
    let cleanImageData = imageData;
    if (imageData.startsWith("data:image")) {
      cleanImageData = imageData.split(",")[1];
    }

    const systemPrompt = `당신은 현대 미술 큐레이터입니다. 작품 이미지를 보고 다음 정보를 분석하여 JSON 형식으로만 응답하세요.

분석 요소:
1. style: 화풍/특징 (현대적, 동화같은, 추상적, 미니멀 등)
2. mood: 공간 분위기 (사랑스러움, 고요함, 활기참 등)
3. artist: 작가명 (입력 없으면 추정, 한국 작가명 형식)

응답은 정확히 이 JSON 형식만 사용:
{"style":"문구","mood":"감정","artist":"이름"}`;

    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 500,
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: "image/jpeg",
                data: cleanImageData,
              },
            },
            {
              type: "text",
              text: `이 작품을 분석해주세요.${
                artistName ? ` 작가명은 ${artistName}입니다.` : ""
              }`,
            },
          ],
        },
      ],
    });

    const analysisText = message.content[0].text;
    let analysis;

    try {
      // JSON 추출
      const jsonMatch = analysisText.match(/\{[\s\S]*\}/);
      analysis = JSON.parse(jsonMatch ? jsonMatch[0] : analysisText);
    } catch (e) {
      return res
        .status(400)
        .json({ error: "Failed to parse AI response" });
    }

    const style = analysis.style || "현대적 감각의";
    const mood = analysis.mood || "미학적";
    const finalArtist = analysis.artist || "미상";

    const recommendation = `고객님 담당 큐레이터의 소견으로는,[${style}] 공간에 [${mood}]을을 더해줄 수 있는 [${finalArtist} 작가님]의 작품을 가장 추천드리는데요! 아래 작품으로 이벤트 적용 받아 감상해보시는 건 어떠실까요? :)`;

    res.status(200).json({
      success: true,
      recommendation,
      style,
      mood,
      artist: finalArtist,
    });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Internal server error",
    });
  }
};
