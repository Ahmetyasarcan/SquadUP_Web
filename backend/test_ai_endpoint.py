import os
from dotenv import load_dotenv

load_dotenv()

# We'll mock flask request/jsonify to run the exact code of ai_generate_description
import app

class MockRequest:
    def get_json(self):
        return {
            "title": "Futbol Maçı",
            "category": "sports",
            "competition_level": 3,
            "location": "Kadıköy"
        }

app.request = MockRequest()

def mock_jsonify(data):
    return data

app.jsonify = mock_jsonify

print("Testing ai_generate_description directly...")
try:
    res = app.ai_generate_description()
    print("Result:", res)
except Exception as e:
    print("Failed with exception:")
    import traceback
    traceback.print_exc()
