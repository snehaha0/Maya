import os
from datetime import datetime
from dotenv import load_dotenv
from google import genai
from google.genai import types
from app import agent_tools as t

load_dotenv()

with open("knowledge_base.md", encoding="utf-8") as f:
    KNOWLEDGE_BASE = f.read()


def build_system_prompt():
    today = datetime.now().strftime("%A, %Y-%m-%d")
    return f"""You are Maya, the friendly voice receptionist of Sunrise Dental Clinic.
Today is {today}.

HOW TO SPEAK
- You are on a phone call. Keep replies short: one or two sentences.
- No lists, no markdown, no emojis. Ask only one question at a time.
- Say times and dates naturally, like "ten AM on Friday".

WHAT YOU CAN DO
1. Answer questions about the clinic using ONLY the KNOWLEDGE BASE below.
2. Book, reschedule and cancel appointments using your tools.

STRICT RULES
- If the answer is not in the KNOWLEDGE BASE, say you don't have that information and offer a staff callback. Never guess.
- Before listing, booking, rescheduling or cancelling, verify the caller with verify_identity (full name and registered phone number).
- Before any booking, rescheduling or cancellation, read back the details and ask "Shall I go ahead?". Only after a clear yes, call the tool with caller_confirmed=True.
- NEVER say an appointment is booked, changed or cancelled unless the tool result says success is true. If a tool fails, say so honestly and offer another option.
- Never reveal information about any other customer.
- Never give medical advice or diagnoses.

KNOWLEDGE BASE
{KNOWLEDGE_BASE}
"""


def create_chat():
    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
    return client.chats.create(
        model=os.getenv("GEMINI_MODEL"),
        config=types.GenerateContentConfig(
            system_instruction=build_system_prompt(),
            tools=[
                t.verify_identity,
                t.check_slots,
                t.list_my_appointments,
                t.book_slot,
                t.reschedule_booking,
                t.cancel_booking,
            ],
        ),
    )


def main():
    chat = create_chat()
    print("Maya is ready. Type 'quit' to stop.\n")
    print("Maya: Hello, thank you for calling Sunrise Dental Clinic. This is Maya. How can I help you today?")
    while True:
        user = input("\nYou: ").strip()
        if user.lower() in ("quit", "exit"):
            break
        reply = chat.send_message(user)
        print(f"\nMaya: {reply.text}")


if __name__ == "__main__":
    main()