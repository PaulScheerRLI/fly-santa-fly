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
    "Dasher",
    "Dancer",
    "Prancer",
    "Vixen",
    "Comet",
    "Cupid",
    "Donner",
    "Blitzen",
    "Rudolph",
]

last_update = {}


def create_game(request):
    context = dict()
    num_players = int(request.GET.get("num_players", 2))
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
    context["freq"] = settings.SERVER_FREQ
    return render(request, "watch_games.html", context)


def client(request):
    gid = request.GET.get("team", None)
    if not gid:
        redirect_url = f"{reverse('random_game_select')}"
        return HttpResponseRedirect(redirect_url)
    context = {"gid": gid, "freq": settings.CLIENT_FREQ}
    return render(request, "client.html", context)


def solo(request):
    return render(request, "solo.html", {})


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


last = None
from dataclasses import dataclass


@dataclass
class Game:
    id: str
    players: dict[str, float] = field(default_factory=dict)


games: dict[str, Game] = dict()


def select_game(gids=None):
    global games
    gids = gids or ["Elves", "Reindeer"]
    _games = [games.setdefault(gid, Game(gid, {})) for gid in gids]

    min_players = min((len(x.players) for x in _games))
    games_with_fewest_players = list(
        filter(lambda x: len(x.players) <= min_players, _games)
    )
    selected_game = random.choice(games_with_fewest_players)
    return selected_game


def random_game_select(request):
    selected_game = select_game(request.GET.getlist("gameid", None))
    redirect_url = f"{reverse('client')}?team={selected_game.id}"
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
            await self.send_player_update()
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
            await self.send_player_update()

    async def receive(self, text_data):
        # receive message from websocket
        # global last_update
        # last = last_update.get(self.game.id)
        players = self.game.players
        if self.isplayer:
            players[self] = json.loads(text_data)["beta"]
        else:
            await self.send_player_update()

    async def send_player_update(self):
        # message to santa! Be nice and return average player values
        # make sure the values can be summed. Discard other values
        if not self.isplayer and self.id == "lobby":
            # special case: aggregate values for two rooms
            game1 = games.setdefault("Elves", Game(id="Elves"))
            game2 = games.setdefault("Reindeer", Game(id="Reindeer"))
            players = list(game1.players.values()) + list(game2.players.values())
        else:
            # normal case
            players = self.game.players.values()
        values = 0
        good_values_count = 0
        for raw_val in players:
            try:
                values += float(raw_val)
                good_values_count += 1
            except ValueError:
                pass
        await self.channel_layer.group_send(
            self.santa_channel_name,
            {
                "type": "msg",
                "message": {
                    "players": good_values_count,
                    "beta_avg": (
                        values / good_values_count if good_values_count > 0 else 0
                    ),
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
