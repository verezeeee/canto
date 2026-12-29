"""Servidor MCP do Canto: dá ao agente acesso às notas. Fala só por entrada e saída padrão."""
import json
import os
import sys
import time
import uuid

DIR = os.environ.get("CANTO_DIR", "")
AGENT = os.environ.get("CANTO_AGENT", "")
SHAPES = {"rectangle": "retângulo", "diamond": "losango", "ellipse": "elipse"}
STATES = {
    "ready": "pronto", "working": "trabalhando", "waiting": "esperando o usuário",
    "done": "terminou", "ended": "encerrado",
}
CLOSED_AFTER = 1.5


def tool(name, description, properties=None):
    schema = {"type": "object", "properties": properties or {}, "required": list(properties or {})}
    return {"name": name, "description": description, "inputSchema": schema}


TOOLS = [
    tool("lembretes", "Lista os lembretes do usuário no Canto, com id e estado."),
    tool("adicionar_lembrete", "Cria um lembrete curto no Canto.", {"texto": {"type": "string"}}),
    tool("concluir_lembrete", "Marca um lembrete do Canto como feito.", {"id": {"type": "string"}}),
    tool("fluxo", "Descreve em texto o fluxo desenhado no Canto: caixas, ligações, textos e agentes."),
]


class ToolError(Exception):
    pass


def one_line(text):
    return " ".join(str(text).split())


def notes():
    try:
        with open(os.path.join(DIR, "notas.json"), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}
    except (OSError, ValueError) as e:
        raise ToolError("Não consegui ler as notas do Canto. Tente de novo.") from e


def send(request, done):
    base = os.path.join(DIR, "pedidos", f"{time.time_ns()}-{os.getpid()}")
    try:
        with open(base + ".tmp", "w", encoding="utf-8") as f:
            json.dump({**request, "agent": AGENT}, f, ensure_ascii=False)
        os.rename(base + ".tmp", base + ".json")
    except OSError as e:
        raise ToolError("Não consegui enviar o pedido ao Canto.") from e
    limit = time.monotonic() + CLOSED_AFTER
    while time.monotonic() < limit:
        if not os.path.exists(base + ".json"):
            return done
        time.sleep(0.05)
    return "Pedido guardado. O Canto está fechado ou ocupado; ele aplica assim que puder."


def reminders(_):
    lines = [f"[{'x' if r['done'] else ' '}] {r['id']}: {r['text']}" for r in notes().get("reminders", [])]
    return "\n".join(lines) or "Nenhum lembrete."


def add_reminder(args):
    text = args.get("texto")
    text = one_line(text) if isinstance(text, str) else ""
    if not text:
        raise ToolError("O lembrete precisa de texto.")
    if len(text.encode("utf-16-le")) > 4000:  # o Canto conta em UTF-16
        raise ToolError("Lembrete longo demais: máximo de 2000 caracteres.")
    return send({"type": "add", "id": str(uuid.uuid4()), "text": text}, "Lembrete adicionado.")


def complete_reminder(args):
    wanted = args.get("id")
    if not any(r["id"] == wanted for r in notes().get("reminders", [])):
        raise ToolError("Não existe lembrete com esse id. Use a ferramenta lembretes para ver os ids.")
    return send({"type": "complete", "id": wanted}, "Lembrete concluído.")


def flow(_):
    data = notes()
    elements = [e for e in data.get("scene", {}).get("elements", []) if not e.get("isDeleted")]
    ids = {e["id"] for e in elements}
    agents = data.get("agents") or []
    names = {a["id"]: a["name"] for a in agents}
    inner = {}
    for e in elements:
        if e["type"] == "text" and e.get("containerId") in ids:
            inner[e["containerId"]] = one_line(e.get("text", ""))

    labels, frames, boxes = {}, {}, []
    for e in elements:
        agent = (e.get("customData") or {}).get("agentId")
        if agent in names:
            frames.setdefault(agent, []).append(e["id"])
            labels[e["id"]] = f"agente {names[agent]}"
        elif e["type"] in SHAPES:
            labels[e["id"]] = inner.get(e["id"]) or "sem texto"
            boxes.append(f"- {labels[e['id']]} ({SHAPES[e['type']]})")
        elif e["type"] == "text" and e.get("containerId") not in ids:
            labels[e["id"]] = one_line(e.get("text", ""))

    links, near = [], {}
    for e in elements:
        if e["type"] != "arrow":
            continue
        start, end = ((e.get(k) or {}).get("elementId") for k in ("startBinding", "endBinding"))
        note = f": {inner[e['id']]}" if inner.get(e["id"]) else ""
        links.append(f"- {labels.get(start, '(solta)')} -> {labels.get(end, '(solta)')}{note}")
        near.setdefault(start, []).append(labels.get(end))
        near.setdefault(end, []).append(labels.get(start))

    loose = [f"- {labels[e['id']]}" for e in elements if e["type"] == "text" and e["id"] in labels]
    people = []
    for a in agents:
        you = " (você)" if a["id"] == AGENT else ""
        line = f"- {a['name']}{you}, {STATES.get(a['state'], a['state'])}, em {a['folder']}"
        if a["id"] not in frames:
            line += ", fora do quadro"
        else:
            to = [n for f in frames[a["id"]] for n in near.get(f, []) if n]
            line += f", ligado a: {', '.join(to)}" if to else ""
        people.append(line)

    groups = [("Caixas", boxes), ("Ligações", links), ("Textos soltos", loose), ("Agentes", people)]
    return "\n\n".join("\n".join([title + ":", *lines]) for title, lines in groups if lines) or "O quadro está vazio."


CALLS = {
    "lembretes": reminders, "adicionar_lembrete": add_reminder,
    "concluir_lembrete": complete_reminder, "fluxo": flow,
}


def call(params):
    run = CALLS.get(params.get("name"))
    try:
        if not run:
            raise ToolError("Ferramenta desconhecida.")
        args = params.get("arguments")
        return {"content": [{"type": "text", "text": run(args if isinstance(args, dict) else {})}]}
    except ToolError as e:
        return {"content": [{"type": "text", "text": str(e)}], "isError": True}


def handle(message):
    method, params = message.get("method"), message.get("params") or {}
    if method == "initialize":
        return {
            "protocolVersion": params.get("protocolVersion", "2025-06-18"),
            "capabilities": {"tools": {}},
            "serverInfo": {"name": "canto", "version": "1"},
        }
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": TOOLS}
    if method == "tools/call":
        return call(params)
    return None


def main():
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    for line in sys.stdin:
        try:
            message = json.loads(line)
        except ValueError:
            continue
        if "id" not in message:
            continue
        result = handle(message)
        reply = {"jsonrpc": "2.0", "id": message["id"]}
        reply.update({"error": {"code": -32601, "message": "Método desconhecido"}} if result is None else {"result": result})
        print(json.dumps(reply, ensure_ascii=False), flush=True)


main()
