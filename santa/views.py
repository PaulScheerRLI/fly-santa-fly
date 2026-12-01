from dataclasses import field
from django.http import HttpResponseRedirect
import random
from django.urls import reverse
from typing import NamedTuple
from pathlib import Path
import time

from django.conf import settings
from django.http import HttpResponse, FileResponse
from django.shortcuts import render

from channels.generic.websocket import AsyncWebsocketConsumer
import json
import socket

words = [
    "unicorn",
    "wizard",
    "goblin",
    "dragon",
    "phoenix",
    "mermaid",
    "fairy",
    "sorcerer",
    "witch",
    "warlock",
    "griffin",
    "pegasus",
    "centaur",
    "troll",
    "elf",
    "dwarf",
    "vampire",
    "werewolf",
    "zombie",
    "ghost",
    "specter",
    "demon",
    "angel",
    "druid",
    "spellbook",
    "wand",
    "potion",
    "crystal",
    "amulet",
    "talisman",
    "rune",
    "sigil",
    "enchantment",
    "curse",
    "hex",
    "charm",
    "alchemy",
    "illusion",
    "fireball",
    "lightning",
    "thunder",
    "frost",
    "shadow",
    "stardust",
    "moonlight",
    "sunfire",
    "ether",
    "mana",
    "arcane",
    "mystic",
    "celestial",
    "astral",
    "mystery",
    "prophecy",
    "oracle",
    "destiny",
    "fate",
    "dimension",
    "portal",
    "sanctuary",
    "labyrinth",
    "abyss",
    "underworld",
    "kingdom",
    "enchanted",
    "magical",
    "mythical",
    "legendary",
    "ancient",
    "immortal",
    "eternal",
    "divine",
    "forbidden",
    "sacred",
    "haunted",
    "cursed",
    "blessed",
    "dragonfire",
    "spellbound",
    "nightshade",
    "moonstone",
    "starlight",
    "darkness",
    "mirage",
    "wraith",
    "basilisk",
    "kraken",
    "leviathan",
    "sphinx",
    "hydra",
]

last_update = {}


def create_game(request):
    context = dict()
    num_players = int(request.POST.get("num_players", 2))
    num_players = min(max(1, num_players), 4)
    gameids = random.sample(words, k=num_players)
    redirect_url = reverse(
        "watch", query=tuple(("gameid", gameid) for gameid in gameids)
    )
    return HttpResponseRedirect(redirect_url)


def watch_games(request):
    context = dict()
    gameids = request.GET.getlist("gameid")
    context["games"] = gameids
    if not settings.IP:
        # get own IP
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0)
        # doesn't even have to be reachable
        try:
            s.connect(("213.61.198.13", 1))  # RLI
            ip = s.getsockname()[0]
            s.close()
        except:
            ip = "123"
    else:
        ip = settings.IP
    context |= {"ip": ip, "port": settings.PORT}
    return render(request, "watch_games.html", context)


def click(request, gid):
    context = dict(gid=gid, freq=settings.CLIENT_FREQ)
    return render(request, "client.html", context)


def lobby(request):
    if not settings.IP:
        # get own IP
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0)
        # doesn't even have to be reachable
        try:
            s.connect(("213.61.198.13", 1))  # RLI
            ip = s.getsockname()[0]
            s.close()
        except:
            ip = "123"
    else:
        ip = settings.IP
    return render(
        request,
        "lobby.html",
        {"ip": ip, "port": settings.PORT, "freq": settings.SERVER_FREQ},
    )


def navigation(request):
    return render(request, "device_orientation.html")


players = dict()  # ip -> position [-1, 1]


last = None
from dataclasses import dataclass


@dataclass
class Game:
    id: str
    players: dict[str, float] = field(default_factory=dict)


games: dict[str, Game] = dict()


def random_game_select(request):
    global games
    gids = request.GET.getlist("gameid")
    _games = [games.setdefault(gid, Game(gid, {})) for gid in gids]

    min_players = min((len(x.players) for x in _games))
    games_with_fewest_players = list(
        filter(lambda x: len(x.players) <= min_players, _games)
    )
    selected_game = random.choice(games_with_fewest_players)
    redirect_url = reverse("click", kwargs={"gid": selected_game.id})
    return HttpResponseRedirect(redirect_url)


class Consumer(AsyncWebsocketConsumer):
    async def connect(self):
        # join room group
        kwargs = self.scope["url_route"]["kwargs"]
        gid = kwargs["gid"]
        self.id = gid
        self.isplayer = kwargs["isplayer"] == "player"
        self.santa_channel_name = f"santa_{gid}"
        print(self.santa_channel_name)
        self.players_channel_name = f"players_{gid}"
        game = games.setdefault(gid, Game(id=gid))
        self.game = game

        if not self.isplayer:
            await self.channel_layer.group_add(
                self.santa_channel_name, self.channel_name
            )
        else:
            game.players[self] = 0
            await self.channel_layer.group_add(
                self.players_channel_name, self.channel_name
            )
            # player joined: send message to santa
            await self.channel_layer.group_send(
                self.santa_channel_name,
                {
                    "type": "msg",
                    "message": {
                        "players": len(game.players),
                        "beta_avg": sum(game.players.values()) / len(game.players),
                    },
                },
            )
        await self.accept()

    async def disconnect(self, close_code):
        # leave room group
        if not self.isplayer:
            await self.channel_layer.group_discard(
                self.santa_channel_name, self.channel_name
            )
        else:
            players = self.game.players
            players.pop(self, None)
            watchers = []
            if not players and not watchers:
                del games[self.id]
            await self.channel_layer.group_discard(
                self.players_channel_name, self.channel_name
            )
            await self.channel_layer.group_send(
                self.santa_channel_name,
                {
                    "type": "msg",
                    "message": {
                        "players": len(players),
                        "beta_avg": (
                            sum(players.values()) / len(players) if len(players) else 0
                        ),
                    },
                },
            )

    async def receive(self, text_data):
        # receive message from websocket
        # global last_update
        # last = last_update.get(self.game.id)
        players = self.game.players
        if self.isplayer:
            players[self] = json.loads(text_data)["beta"]
        # if last:
        #     now = time.time()
        #     # throttle to 100 ms
        #     if now - last < 0.050:
        #         return
        #     last = now
        # last_update[self.game.id] = last or time.time()
        await self.channel_layer.group_send(
            self.santa_channel_name,
            {
                "type": "msg",
                "message": {
                    "players": len(players),
                    "beta_avg": sum(players.values()) / len(players),
                },
            },
        )

    async def msg(self, message):
        await self.send(text_data=json.dumps(message["message"]))


def serve_xml_level(request):
    file_path = Path(settings.ROOT_DIR) / "santa/static/Level1.svg"
    return FileResponse(open(file_path, "rb"), content_type="application/xml")


def single_play(request):
    return render(request, "single_play.html")
