import os
from dotenv import load_dotenv
from google import genai

load_dotenv()

key = os.getenv("GEMINI_API_KEY")
model = os.getenv("GEMINI_MODEL")
print("Key loaded:", bool(key), "| Model:", model)

try:
    client = genai.Client(api_key=key)
    response = client.models.generate_content(
        model=model,
        contents="Say hello in one short sentence.",
    )
    print(response.text)
except Exception as e:
    print("ERROR TYPE:", type(e).__name__)
    print("ERROR MESSAGE:", str(e)[:500])