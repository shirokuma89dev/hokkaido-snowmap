import test from "node:test";
import assert from "node:assert/strict";
import { candidates, onRoute, routeSnow } from "../../src/routes/search.ts";

// 合成データ
const index = { 国道5号: "", 道道5号: "", 道道50号: "" };
test("同じ番号を区別し全角・空白・R表記を受け付ける", () => {
  assert.deepEqual(candidates(index, "５号"), ["国道5号", "道道5号"]);
  assert.deepEqual(candidates(index, "Ｒ ５"), ["国道5号"]);
  assert.deepEqual(candidates(index, "道道 5 号"), ["道道5号"]);
  assert.deepEqual(candidates(index, "国道50号"), []);
  assert.deepEqual(candidates({ 道道1号: "小樽定山渓線" }, "定山渓"), ["道道1号"]);
  assert.ok(onRoute("道道５号 江差木古内線", "道道5号"));
  assert.ok(!onRoute("道道50号", "道道5号"));
  assert.ok(!onRoute("国道5号", "道道5号"));
});

test("路線に沿った両方向の実績を抽出し、交差道路と離れた道路は除外する", () => {
  const line = [[141,43],[141.01,43]];
  const route = {key:"国道5号",lines:[line]};
  const geometry = {type:"MultiLineString", coordinates:[
    [...line, [141.01,43.01]], [[141.01,43.0003],[141,43.0003]],
    [[141.005,42.999],[141.005,43.001]], [[141,43.01],[141.01,43.01]],
  ]};
  const features = [{type:"Feature",properties:{colorClass:2},geometry}];
  const result = routeSnow(route,features);
  assert.deepEqual(result.map(f=>f.geometry.coordinates), [line,geometry.coordinates[1]]);
  assert.equal(result[0].properties.colorClass,2);
  assert.deepEqual(routeSnow({...route,key:"道道5号"},features),[]);
});
