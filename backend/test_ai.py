import os
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

api_key = os.environ.get("GEMINI_API_KEY")
print("API Key exists:", bool(api_key))
print("API Key:", api_key)

try:
    genai.configure(api_key=api_key)
    model = genai.GenerativeModel('gemini-1.5-flash')
    
    prompt = (
        f"Sen SquadUp uygulamasının akıllı yapay zeka asistanısın. "
        f"Kullanıcı şu bilgilerle bir etkinlik oluşturuyor:\n"
        f"- Başlık: Futbol Maçı\n"
        f"- Kategori: sports\n"
        f"- Seviye: 3/5\n"
        f"- Konum: Kadıköy\n\n"
        f"Bu aktivite için katılımcıları cezbedecek, kısa, enerjik, samimi ve Türkçe bir açıklama metni oluştur. "
        f"Metin maksimum 2-3 cümle olsun ve emoji içersin. Başka hiçbir açıklama yazma, sadece metnin kendisini dön."
    )
    print("Sending request to Gemini...")
    response = model.generate_content(prompt)
    print("Response text:", response.text)
except Exception as e:
    print("Error occurred:")
    import traceback
    traceback.print_exc()
