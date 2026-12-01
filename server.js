import express from "express";
import cors from "cors";
import { newsRoute } from "./news.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const API_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";

app.get("/health", (_req, res) => res.json({ ok: true, service: "My Study AI" }));

app.get("/api/news", (req, res) => newsRoute(req, res));

app.post("/api/chat", async (req, res) => {
  try {
    if (!API_KEY) return res.status(503).json({ error: "Máy chủ chưa được cấu hình API key." });
    const { message, schedule = [] } = req.body || {};
    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Vui lòng nhập yêu cầu lập lịch." });
    }

    const instructions = `
Bạn là trợ lý lập lịch học của ứng dụng My Study. Trả lời bằng tiếng Việt, rõ ràng, phù hợp học sinh.
Hãy dựa vào yêu cầu và lịch hiện có để đề xuất thời gian hợp lý, có giờ nghỉ.
Không tự giả định các khoảng thời gian rảnh nếu người dùng chưa cung cấp; hãy hỏi lại nếu thiếu dữ liệu quan trọng.
Luôn trả về JSON hợp lệ theo cấu trúc:
{"reply":"lời giải thích ngắn","events":[{"title":"Tên hoạt động","date":"YYYY-MM-DD","start":"HH:MM","end":"HH:MM","notes":"ghi chú"}]}
Nếu chưa đủ thông tin để tạo lịch, trả events là [] và hỏi lại trong reply.
Chỉ tạo lịch trong tương lai hoặc ngày được người dùng chỉ định. Không tạo lịch trùng với lịch hiện có.
`;
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: JSON.stringify({ request: message, existingSchedule: schedule }) }
        ],
        temperature: 0.4
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(502).json({ error: data?.error?.message || "Không gọi được dịch vụ AI." });
    }
    const content = data?.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(content);
    res.json({
      reply: String(parsed.reply || "Mình đã xem yêu cầu của bạn."),
      events: Array.isArray(parsed.events) ? parsed.events : []
    });
  } catch (err) {
    res.status(500).json({ error: "Máy chủ AI gặp lỗi. Vui lòng thử lại sau." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`My Study AI backend listening on ${port}`));
