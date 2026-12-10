// Dont allow double jump DONE
// Score Top left Done
// Some Level Design Done
// Player stationary DONE
// Increasing speed
// Start Screen
// music
// DeltaTime DOne

// px per second per second
const width = 700;
const height = 800;
const startEvent = new Event("StartGame");
const winEvent = new Event("Win");

const bounceEvent = new Event("Bounce");
const scorePointEvent = new Event("ScorePoint");

const startMode = new Event("startMode");
// Gamesettings
let motion_system = 2;
// accelartion based settings, inertia inside acc_factor
let acc_factor = 1;
// speed based_settings
//speed inertia determines how fast target_speed is reached
let speed_inertia = 20;
// position_based setting
let position_inertia = 1;
// generic motion setting, also scales the command to max speed in speed mode
let max_speed = 500;
let up_speed = 100;
let up_speed_max = 300; // speed at the end of the game
let game_duration = 60; //s
let command_max = 1;
let bounce_factor = 1;


window.addEventListener('DOMContentLoaded', () => {
  document.querySelector("[name='motion_system']").value = motion_system
  document.querySelector("[name='acc_factor']").value = acc_factor
  document.querySelector("[name='speed_inertia']").value = speed_inertia
  document.querySelector("[name='position_inertia']").value = position_inertia
  document.querySelector("[name='max_speed']").value = max_speed
  document.querySelector("[name='up_speed']").value = up_speed
  document.querySelector("[name='command_max']").value = command_max
  document.querySelector("[name='bounce_factor']").value = bounce_factor
  document.querySelector("[name='game_duration']").value = game_duration
  document.querySelector("[name='up_speed_max']").value = up_speed_max
}
)

class Gamestate {
  constructor(ctx) {
    this.drawables = new Array();
    this.player = null;
    this.currentMode = this.play;
    this.mode = "play";
    this.ctx = ctx;
    this.y_pos = 0;
    this.x_command = 0;
    this.playTime = 0;
    this.score = 0;
    this.up_speed = null;
    this.dt = 1;
    this.debug = true;
    this.background = null;
    this.background_y = 0;
    this.gifts = [];
    this.victory = null;
    this.victoryScreenImg = null;
    this.gameoverScreenImg = null;
    this.startScreenImg = null;
    this.lastDraw = null;
    this.missed = 0;
  }

  move_command(num) {
    this.x_command = num;
  }

  addDrawable(drawable) {
    if (drawable instanceof Player) {
      this.player = drawable;
    } else {
      this.drawables.push(drawable);
    }
  }

  addVictory(x) {
    this.victory = x;
  }

  drawCountdown() {
    this.draw(this.ctx);
    const x_mid = this.ctx.canvas.width / 2;
    const y_mid = 2 * this.ctx.canvas.height / 5;
    this.ctx.font = "48px serif";
    this.ctx.fillStyle = "black";
    this.playTime += this.dt;
    this.breakTextCenter(this.ctx, "Start in " + Math.abs((this.playTime * -1)).toFixed(0) + " s", 20, y_mid, x_mid, 5)
    this.ctx.fillStyle = "beige";

    if (this.playTime >= 0) {
      this.switchMode("play4real");
    }
  }

  set_dt(dt) {
    if (this.debug) {
      this.dt = 1 / 60;
      return;
    }
    this.dt = dt;
  }

  switchMode(mode) {
    switch (mode) {
      case "startscreen":
        window.dispatchEvent(startMode);
        this.currentMode = this.startmode;
        break;
      case "play":
        this.player.x_speed = 0;

        // align background bottom with canvas bottom
        // default (0) would align the top of the canvas with the top of the image
        // this means the image cant move down for the illusion of upward movement
        let s = this.ctx.canvas.width / this.background.width;
        this.background_y = -this.background.height * s + this.ctx.canvas.height

        reset_level(this);
        this.draw(this.ctx);
        this.playTime = -3;
        window.dispatchEvent(startEvent);
        this.currentMode = () => this.drawCountdown();
        break;
      case "play4real":
        reset_level(this);
        this.player.x_speed = 0;
        this.player.y_speed = 0;
        let e = new CustomEvent("StartMove", { detail: this.playTime });
        window.dispatchEvent(e);
        this.drawText = drawText;
        this.currentMode = this.play;
        break;
      case "victory":
        window.dispatchEvent(winEvent);
        this.currentMode = this.victorymode;
        break;
      default:
        assert(False);
        this.mode = mode;
    }
  }
  drawText(_, __) {
  }

  move() {
    let event = new CustomEvent('move', { detail: this })
    document.dispatchEvent(event)
    this.background_y += this.up_speed * this.dt / 16;
    let outside = []
    let i = 0;
    for (const drawable of this.drawables) {
      drawable.y_pos += this.up_speed * this.dt;
      // remove all items to  the left of the screen
      if (drawable.y_pos > this.ctx.canvas.height) {
        outside.push(i)
        if (drawable.canCollide) this.missed += 1;
      }
      i++;
    }
    for (const i of outside.reverse()) {
      this.drawables.splice(i, 1);
    }
    let d_y = this.player.y_speed * this.dt;
    this.player.y_pos += d_y;

    let new_x_speed
    let command = clamp(-command_max, this.x_command, command_max)
    // first motion_system
    // command is accelartion
    if (typeof motion_system === 'undefined' || motion_system == 1) {
      new_x_speed = this.player.x_speed + command * acc_factor
    } else if (motion_system == 2) {
      // second motion_system
      // command is target speed. Some inertia
      let target_speed = command * max_speed
      new_x_speed = this.player.x_speed + (target_speed - this.player.x_speed) / Math.max(1, speed_inertia)

    } else {
      const x_pos_target = (command + command_max) / (2 * command_max) * this.ctx.canvas.width
      new_x_speed = (x_pos_target - this.player.x_pos) / position_inertia
      // console.log(this.x_command, x_pos_target, this.player.x_pos, this.player.x_speed)
    }
    new_x_speed = clamp(-max_speed, new_x_speed, max_speed)
    this.player.x_speed = new_x_speed;
    this.player.x_pos += (new_x_speed * this.dt);
    const min_speed = 10
    if (this.player.x_pos > width - this.player.width) {
      if (Math.abs(this.player.x_speed) > 0.2 * max_speed) {
        window.dispatchEvent(bounceEvent);
      }
      this.player.x_speed = Math.min(-Math.abs(this.player.x_speed) * bounce_factor, -min_speed);
    }
    else if (this.player.x_pos < 0) {
      if (Math.abs(this.player.x_speed) > 0.2 * max_speed) {
        window.dispatchEvent(bounceEvent);
      }
      this.player.x_speed = Math.max(Math.abs(this.player.x_speed) * bounce_factor, min_speed);
    }
    // make sure the player does not get lost
    this.player.x_pos = clamp(0, this.player.x_pos, width - this.player.width)
  }

  play() {
    if (this.playTime > game_duration) {
      this.switchMode("victory")
    }
    // let now = performance.now();
    // this.dt = (now - this.lastDraw ?? now) / 1000;
    // this.lastDraw = performance.now();
    // console.log(1 / this.dt);



    this.playTime += this.dt;
    this.up_speed = up_speed + this.playTime / game_duration * (up_speed_max - up_speed)
    this.draw(this.ctx);
    this.drawText("Score: " + (this.score).toFixed(0), this.ctx, 30, 50);

    this.ctx.font = "30px serif";
    this.ctx.fillStyle = "#808080";
    this.ctx.fillText("Missed: " + this.missed, 30, this.ctx.canvas.height - 10);
    this.ctx.fillStyle = "beige";
    let remaining_time = game_duration - this.playTime;
    if (remaining_time > 10)
      this.drawText(remaining_time.toFixed(0), this.ctx, 420, 50);
    else
      this.drawText(remaining_time.toFixed(0), this.ctx, 420, 50, "red");
    this.move();
    this.checkCollision();
    // cleanup of stale drawables
    let arr = this.drawables
    for (let i = arr.length - 1; i >= 0; i--) {
      let drawable = arr[i]
      if (drawable.y_pos > this.ctx.canvas.height + 100) {
        arr.splice(i, 1);
      }
    }
    // lastRenderTime = currentTime;
    // better keep it at the end in case something throws in this callback,
    // we don't want it to throw every painting frames indefinitely
  }
  victorymode() {

    let x_mid = this.ctx.canvas.width / 2;
    let y_mid = 2 * this.ctx.canvas.height / 5;
    let w = this.ctx.canvas.width * 0.7;
    let d = (this.ctx.canvas.width - w) / 2
    let victoryBox = new Box(d, 0, w, w)
    victoryBox.images = [this.startScreenImg]
    this.player.x_speed = 0;
    this.addDrawable(victoryBox);
    this.currentMode = () => {
      this.draw(this.ctx);
      this.ctx.font = "48px serif";
      this.ctx.fillStyle = "white";
      const text = `Congratulations!               You gathered ${this.score} gifts`
      this.breakTextCenter(this.ctx, text, 20, y_mid, x_mid, 5)
      this.ctx.fillStyle = "beige";

      this.ctx.font = "30px serif";
      this.ctx.fillStyle = "#808080";
      this.ctx.fillText("Missed: " + this.missed, 30, this.ctx.canvas.height - 10);
      this.ctx.fillStyle = "beige";
    }

  }
  startmode() {
    let x_mid = this.ctx.canvas.width / 2;
    let y_mid = 2 * this.ctx.canvas.height / 5;
    let w = this.ctx.canvas.width * 0.7;
    let h = this.startScreenImg.height;
    let d = (this.ctx.canvas.width - w) / 2
    let victoryBox = new Box(d, 0, w, w)
    victoryBox.images = [this.startScreenImg]
    this.addDrawable(victoryBox);
    this.player.x_speed = 0;
    this.up_speed = 0;
    this.currentMode = () => {
      this.draw(this.ctx)
      this.ctx.font = "48px serif";
      this.ctx.fillStyle = "white";
      const text = `Help Santa gather the lost items. You have ${game_duration} seconds!`
      this.breakTextCenter(this.ctx, text, 20, y_mid, x_mid, 5)
      this.ctx.fillStyle = "beige";
      this.move();
    }
  }

  breakTextCenter(ctx, text, chars, y_start, x_center, gap) {
    let i = 0
    let delta = 0
    let gap_ = gap ?? 0
    while (i < text.length - 1) {
      //find first whitespace after chars
      const sub = text.substring(i + chars)
      const found = sub.search(/\s/)
      const index = found > -1 ? found + 1 : text.length
      const foundIndex = i + chars + index
      const line = text.substring(i, foundIndex).trim()
      i = foundIndex
      const metrics = this.ctx.measureText(line);
      const width = metrics.width;
      const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
      ctx.fillText(line, x_center - width / 2, y_start + delta + gap);
      delta += height + gap
    }
  }

  draw(canvasContext) {
    // canvasContext.fillRect(0, 0, canvasContext.canvas.width / 2, canvasContext.canvas.height);
    let s = canvasContext.canvas.width / this.background.width;
    let x_left = 0;
    canvasContext.drawImage(this.background, x_left, this.background_y, this.background.width * s, this.background.height * s);
    for (let i = 0; i < this.drawables.length; i++) {
      this.drawables[i].draw(canvasContext);
    }
    if (this.player != null) {
      this.player.draw(canvasContext);
    }
  }

  checkCollision() {
    if (this.player == null) {
      console.log("No PLayer -> no collision");
      return false;
    }
    let hasCollided1 = false;
    let hasCollided2 = false;

    for (let i = 0; i < this.drawables.length; i++) {
      // convex points of player penetrate verticies of drawable
      let drawable = this.drawables[i];
      hasCollided1 = drawable.checkCollision(this.player);
      hasCollided2 = this.player.checkCollision(drawable);
      if (!hasCollided1 && !hasCollided2) {
        continue;
      }
      drawable.images = null;
      // make transparent
      drawable.color = "#00000015"
      drawable.canCollide = false
      this.score++;
      window.dispatchEvent(scorePointEvent);


    }
    return false;
  }
}




function drawText(text, canvasContext, x, y, color = "black") {
  canvasContext.font = "48px serif";
  canvasContext.fillStyle = color;
  canvasContext.fillText(text, x, y);
  canvasContext.fillStyle = "beige";
}
class Drawable {
  constructor(canCollide) {
    this.canCollide = canCollide;
  }
  draw(canvasContext) {
    console.log("Drawing");
  }

  checkCollision(drawable) {
    if (!this.canCollide || !drawable.canCollide) {
      return false;
    }
    return true;
  }

  convex_points() {
    return new [[2000, 2000], [2001, 2001], [2000, 2001]]();
  }
}
class Text extends Drawable {
  constructor(text, x_pos, y_pos, textSize) {
    super(false);
    this.x_pos = x_pos;
    this.y_pos = y_pos;
    this.textSize = textSize;
    this.text = text;
  }
  draw(canvasContext) {
    canvasContext.font = this.textSize + "px serif";
    canvasContext.fillStyle = "black";
    canvasContext.fillText(this.text, this.x_pos, this.y_pos);
    canvasContext.fillStyle = "beige";
  }


}


class Box extends Drawable {
  constructor(x_pos, y_pos, width, height) {
    super(true);
    this.x_pos = x_pos;
    this.y_pos = y_pos;
    this.width = width;
    this.height = height;
    this.color = "blue";
    this.y_speed = 0;
    this.x_speed = 0;
    this.images = null;
  }

  addImage(image) {
  }

  draw(canvasContext) {
    if (this.images == null) {
      let old_color = canvasContext.fillStyle;
      canvasContext.fillStyle = this.color;
      canvasContext.fillRect(this.x_pos, this.y_pos, this.width, this.height);
      canvasContext.fillStyle = old_color;
      return;
    }
    canvasContext.drawImage(this.images[0], this.x_pos, this.y_pos, this.width, this.height);
  }

  convexPoints() {
    return [[this.x_pos, this.y_pos], [this.x_pos + this.width, this.y_pos], [
      this.x_pos + this.width,
      this.y_pos + this.height,
    ], [this.x_pos, this.y_pos + this.height]];
  }

  getFirstCollisionPointIndex(drawable) {
    let points = drawable.convexPoints();
    for (let i = 0; i < points.length; i++) {
      let x = points[i][0];
      let y = points[i][1];
      if (x > this.x_pos && x < this.x_pos + this.width) {
        if (y > this.y_pos && y < this.y_pos + this.height) {
          return i;
        }
      }
    }
    return null;
  }
  getRayCollision(x, y, x_speed, y_speed) {
    let points = this.convexPoints();
    let minIndex = null;
    let minDistance = null;
    for (let i = 0; i < points.length; i++) {
      let px1 = points[i][0];
      let py1 = points[i][1];
      let dx1 = points[(i + 1) % (points.length)][0] - px1;
      let dy1 = points[(i + 1) % (points.length)][1] - py1;
      let crossPoint = getCrossPoint(px1, py1, dx1, dy1, x, y, x_speed, y_speed);
      if (crossPoint == null) {
        continue;
      }
      let dist = ((x - crossPoint[0]) ** 2 + (y - crossPoint[1]) ** 2) ** 0.5;
      if (minIndex == null || dist <= minDistance) {
        minIndex = i;
        minDistance = dist;
      }
    }
    if (minIndex == null) {
      return null;
    }

    return [[points[minIndex][0], points[minIndex][1]], [
      points[(minIndex + 1) % (points.length)][0],
      points[(minIndex + 1) % (points.length)][1],
    ]];
  }

  checkCollision(drawable) {
    if (!super.checkCollision(drawable)) {
      return false;
    }
    var collison = this.getFirstCollisionPointIndex(drawable);
    if (collison != null) {
      return true;
    }
    return false;
  }
}

function getCrossPoint(px1, py1, dx1, dy1, px2, py2, dx2, dy2) {
  let lambda;
  if (dx1 == 0) {
    if (dx2 == 0) {
      return null;
    }
    lambda = (px1 - px2) / dx2;
  } else {
    let denom = dy2 - dx2 * dy1 / dx1;
    if (denom == 0) {
      return null;
    }
    lambda = (-(py1 - py2) + (px1 - px2) * dy1 / dx1) / (-denom);
  }
  if (lambda > 1 || lambda < 0) {
    // console.log([lambda, px1, py1, dx1,dy1, px2, py2, dx2, dy2]);
  }
  return [px2 + lambda * dx2, py2 + lambda * dy2];
}

function getCollisionVector(points, collision) {
  let dir_vec_xy = [points[1][0] - points[0][0], points[1][1] - points[0][1]];
  let base_vec_xy = [points[0][0], points[0][1]];
  let diff_vec = [base_vec_xy[0] - collision[0], base_vec_xy[1] - collision[1]];
  let res_top = diff_vec[0] * dir_vec_xy[1] - diff_vec[1] * dir_vec_xy[0];
  res_top = res_top / Math.sqrt(dir_vec_xy[0] ** 2 + dir_vec_xy[1] ** 2);

  let vec_length = Math.sqrt(dir_vec_xy.reduce((r, v) => r + v ** 2, 0));
  dir_vec_xy = dir_vec_xy.map((x) => x / vec_length * res_top);
  // Orthogonaler Vektor Weg vom Objekt
  return [dir_vec_xy[1], -dir_vec_xy[0]];
}

class Player extends Box {
  constructor(x_pos, y_pos, width, height) {
    super(true);
    this.x_pos = x_pos;
    this.y_pos = y_pos;
    this.width = width;
    this.height = height;
    this.color = "blue";
    this.y_speed = 0;
    this.x_speed = 0;
    this.images = null;
    // imagenr for animation
    this.i = 0;
  }

  draw(canvasContext) {
    canvasContext.save();
    // move origin to sprite center
    canvasContext.translate(this.x_pos + this.width / 2, this.y_pos + this.height / 2);
    // rotate sprite depending on horizontal speed.
    let angle = Math.min(Math.max(this.x_speed, -max_speed), max_speed) / max_speed * Math.PI / 2 * 0.9;  // -max_speed -> -90°, 0->0, +max_speed -> +90°, only 90% of 90° since the player is always moving upward
    canvasContext.rotate(angle);
    canvasContext.drawImage(this.images[Math.floor(this.i)], -this.width / 2, -this.height / 2, this.width, this.height);
    canvasContext.restore();  // reset rotation and origin
    // assume 30 fps, 10 rotations per second
    this.i = (this.i + 10 / 30) % (this.images.length);
  }
}

function leftTurn(vector) {
  // return the 90° left turned vector for the display ax-system, e.g. y axis
  // goes down
  return [vector[1], -vector[0]]
}
function verticeToVector(vert) {
  return [vert[1][0] - vert[0][0], vert[1][1] - vert[0][1]];

}
function dotProduct(vec1, vec2) {
  return vec1.reduce((sum, x, i) => sum + x * vec2[i], 0);

}
function cycle(i, len) {
  let k = i % len;
  while (k < 0) {
    k += len;
  }
  return k;

}
function vecLength(vec) {
  return Math.sqrt(vec.reduce((sum, x) => sum + x * x));
}

function deepcopyDrawables(drawables) {
  let new_drawables = []
  for (const drawable of drawables) {
    if (drawable instanceof Box) {
      let b = new Box(
        drawable.x_pos,
        drawable.y_pos,
        drawable.width,
        drawable.height,
      )
      b.images = drawable.images;
      b.canCollide = drawable.canCollide;
      new_drawables.push(b);
    }
    if (drawable instanceof Text) {
      let t = new Text(
        drawable.text,
        drawable.x_pos,
        drawable.y_pos,
        drawable.textSize
      )
      new_drawables.push(t);
    }
  }
  return new_drawables;

}


function reset_level(gamestate) {
  this.playTime += 0;
  gamestate.player.y_pos = gamestate.ctx.canvas.height - 180;
  gamestate.player.x_pos = 150;
  gamestate.x_pos = 100;
  gamestate.drawables = [];
  gamestate.score = 0;
  gamestate.up_speed = up_speed;
  gamestate.missed = 0;

  return

  // success screen disabled during dev
  // TODO:ENABLE
  // let victory = new Box(10800, 440 - 250, 200, 250);
  // gamestate.addVictory(10800);
  // victory.images = [victoryImg];
  // victory.canCollide = false;
  // gamestate.addDrawable(victory)

  // generate boxes not via xml but randomly see below
  // let offset = 0;
  // let boxes = generateXmlLevel(svgDoc);
  // for (const box of boxes) {
  //   let new_box = new Box(box.x - offset, box.y, box.width, box.height);
  //   new_box.images = [gamestate.textureImg];
  //   gamestate.addDrawable(new_box);
  // }
  //
}

function add_top_box(x, gamestate, sizeDelta, i) {
  const boxFraction = 14
  const w = gamestate.ctx.canvas.width
  const h = gamestate.ctx.canvas.height
  const boxWidth = w / (boxFraction + (sizeDelta))
  // simple square gifts
  const boxHeight = boxWidth;
  const rx = x
  const ry = 0
  const top = 0
  let new_box = new Box(rx * (w - boxWidth), top - boxHeight, boxWidth, boxHeight);
  let random_texture = gamestate.gifts[i]
  new_box.images = [random_texture];
  gamestate.addDrawable(new_box);
}

function generate_random_boxes() {
  // not used?
  const boxFraction = 10
  const w = gamestate.ctx.canvas.width
  const h = gamestate.ctx.canvas.height
  const boxWidth = w / boxFraction
  const boxHeight = h / boxFraction
  for (let i = 0; i < 100; i++) {
    const rx = Math.random()
    const ry = Math.random()
    const y_offset = 250
    let new_box = new Box(rx * (w - boxWidth), -y_offset * i - y_offset * ry, boxWidth, boxHeight);

    new_box.images = [gamestate.itemImages[0]];
    gamestate.addDrawable(new_box);
  }
}

function clamp(a, b, c) {
  return Math.max(a, Math.min(b, c))

}
