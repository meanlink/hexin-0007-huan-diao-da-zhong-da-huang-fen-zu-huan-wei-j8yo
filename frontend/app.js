import {catalogue} from "./pages/catalogue.js";
import {sweeps} from "./pages/sweeps.js";
import {rack} from "./pages/rack.js";
import {handover} from "./pages/handover.js";

export default {
  title: "环调 · 大钟打簧分组换位",
  subtitle: "回声钟楼养护坊",
  pages: [
    {id: "catalogue", title: "音簧册", render: catalogue},
    {id: "sweeps", title: "测振条带", render: sweeps},
    {id: "rack", title: "换位图", render: rack},
    {id: "handover", title: "回装单", render: handover},
  ],
};
