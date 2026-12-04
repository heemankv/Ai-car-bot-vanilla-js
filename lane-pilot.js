const LANE_POLICY_FORMAT = "lane-policy-v1";

class LanePilot {
  constructor(road, policy, range) {
    this.centers = Array.from({ length: road.laneCount }, (_, lane) => road.getLaneCenter(lane));
    this.dividers = this.centers.slice(1).map((center, index) => (this.centers[index] + center) / 2);
    this.policy = policy;
    this.range = range;
    this.lane = 1;
    this.targetLane = 1;
    this.targetSpeed = 4.95;
    this.framesUntilReview = 0;
  }

  static validate(policy) {
    const { laneCost, clearance, horizon, review } = policy ?? {};
    if (!Number.isFinite(laneCost) || laneCost < 0 || laneCost > 100 ||
        !Number.isFinite(clearance) || clearance < 0 || clearance > 5 ||
        !Number.isInteger(horizon) || horizon < 50 || horizon > 130 ||
        !Number.isInteger(review) || review < 1 || review > 5) {
      throw new Error("Invalid lane policy parameters.");
    }
  }

  drive(car, traffic) {
    const target = this.centers[this.targetLane];
    if (Math.abs(target - car.x) < 2.2 && Math.abs(car.angle) < 0.04) {
      this.lane = this.targetLane;
    }
    if (--this.framesUntilReview <= 0) {
      this.framesUntilReview = this.policy.review;
      this.#plan(car, traffic);
    }
    const turn = this.#steer(car.x, car.angle, this.centers[this.targetLane]);
    car.controls.left = turn === 1;
    car.controls.right = turn === -1;
    car.controls.up = car.speed < this.targetSpeed - 0.065;
    car.controls.down = car.speed > this.targetSpeed + 0.22;
  }

  #steer(x, angle, target) {
    const desired = -clamp((target - x) * 0.024, -0.51, 0.51);
    if (desired - angle > 0.015) return 1;
    if (angle - desired > 0.015) return -1;
    return 0;
  }

  #plan(car, traffic) {
    const nearby = traffic.filter(other => {
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      return dx * dx + dy * dy <= this.range * this.range;
    });
    if (!nearby.length) {
      this.targetSpeed = 4.95;
      return;
    }

    const changing = this.lane !== this.targetLane;
    const lanes = changing ? [this.targetLane, this.lane] :
      [this.lane, this.lane - 1, this.lane + 1].filter(lane => this.centers[lane] !== undefined);
    const speeds = [4.95, 4.4, 3.85, 3.35, 2.94, 2.55, 2.2, 1.8, 1.4, 1, 0.55, 0];
    for (const other of nearby) {
      if (other.speed > 1.35 && other.speed < 3.5) speeds.push(other.speed);
    }

    let bestScore = -Infinity;
    let bestLane = this.targetLane;
    let bestSpeed = 0;
    for (const lane of lanes) {
      for (const speed of speeds) {
        const score = this.#score(car, nearby, lane, speed);
        if (score > bestScore) {
          bestScore = score;
          bestLane = lane;
          bestSpeed = speed;
        }
      }
    }
    this.targetLane = bestLane;
    this.targetSpeed = bestSpeed;
  }

  #speedAfterStep(speed, target, car) {
    if (speed < target - 0.065) return Math.min(car.maxSpeed, speed + car.acceleration) - car.friction;
    if (speed > target + 0.22) return Math.max(0, speed - car.acceleration - car.friction);
    return Math.max(0, speed - car.friction);
  }

  #score(car, traffic, lane, cruise) {
    const { horizon, clearance, laneCost } = this.policy;
    const target = this.centers[lane];
    const halfWidth = car.width / 2;
    const halfLength = car.height / 2;
    let x = car.x;
    let y = 0;
    let angle = car.angle;
    let speed = car.speed;
    let closest = 100;
    let crossingFrames = 0;
    let longestCrossing = 0;
    for (let tick = 0; tick < horizon; tick++) {
      speed = this.#speedAfterStep(speed, cruise, car);
      if (speed) angle += this.#steer(x, angle, target) * 0.03;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      x -= sin * speed;
      y -= cos * speed;
      crossingFrames = this.dividers.some(divider => Math.abs(x - divider) < 4) ? crossingFrames + 1 : 0;
      longestCrossing = Math.max(longestCrossing, crossingFrames);
      const extentX = halfWidth * cos + halfLength * Math.abs(sin);
      const extentY = halfLength * cos + halfWidth * Math.abs(sin);
      for (const other of traffic) {
        const dx = other.x - x;
        if (Math.abs(dx) > extentX + halfWidth + 7) continue;
        const dy = other.y - car.y - y - (tick + 1) * other.speed;
        const lateral = Math.abs(dx) - extentX - halfWidth;
        const longitudinal = Math.abs(dy) - extentY - halfLength;
        if (longitudinal > 90) continue;
        // Project both rectangles onto the road axes and the car's own axes.
        const localWidth = Math.abs(cos * dx - sin * dy) - extentX - halfWidth;
        const localLength = Math.abs(sin * dx + cos * dy) - extentY - halfLength;
        const separation = Math.max(lateral, longitudinal, localWidth, localLength);
        if (separation <= 0) return tick * 9 + closest - y / 10 - 1200;
        if (lateral <= 0 || Math.abs(x - target) > 2.5) closest = Math.min(closest, separation);
      }
    }
    const crossingCost = Math.max(0, longestCrossing - 12) * 8;
    return -y + clearance * closest - (lane === this.targetLane ? 0 : laneCost) - crossingCost;
  }
}
