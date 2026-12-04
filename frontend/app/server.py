from fastapi import FastAPI
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app import maya_agent
from app import agent_tools

app = FastAPI(title="Maya Voice Agent")

state = {"chat": maya_agent.create_chat()}


class ChatRequest(BaseModel):
    message: str


@app.get("/")
def home():
    return FileResponse("static/index.html")


@app.post("/reset")
def reset():
    agent_tools.reset_session()
    state["chat"] = maya_agent.create_chat()
    return {"ok": True}


@app.post("/chat")
def chat(req: ChatRequest):
    reply = state["chat"].send_message(req.message)
    return {"reply": reply.text or "Sorry, could you say that again?"}