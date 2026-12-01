from django.urls import path
from . import views

urlpatterns = [
    path("", views.lobby, name="lobby"),
    # get a click/control view for a specifc gid / game+santa nr combo
    path("click/<str:gid>/", views.click, name="click"),
    # pass gameids as queryparam and connect to rooms
    path("watch/", views.watch_games, name="watch"),
    # endpoint to create a new game with set amount of players
    # redirectes to specific gameid combo view
    path("create_game/", views.create_game, name="create_game"),
    # endpoint to select a random game given a list of games as query_param
    # only games with the fewest amount of players are selected
    path("select_game/", views.random_game_select, name="random_game_select"),
    # endpoint for specific gameid. store num_players in url, so we dont need db
    path("level1/", views.serve_xml_level, name="level1"),
    path("single_play/", views.single_play, name="single_play"),
    path("nav/", views.navigation, name="nav"),
    # path("random_game_select/<str:isplayer>/<int:gameid>/<int:santaid>/", views.Consumer.as_asgi()),
]
websocket_urlpatterns = [
    # per game there are multiple santas. each gets its own endpoint
    path("ws/<str:isplayer>/<str:gid>/", views.Consumer.as_asgi()),
    # # there are multiple games, each with their own id, players are auto added to one of the groups. 
    # path("ws/<int:gameid>/", views.Consumer.as_asgi()),
    # # or join a specific santa group
    # path("ws/<str:isplayer>/<int:gameid>/<int:santaid>/", views.Consumer.as_asgi()), 
    # # join paths are created from the game site, which has the group number as state

]
