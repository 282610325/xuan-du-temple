#!/usr/bin/env python3
"""时间起卦并输出纯 JSON。复用 meihua-yishu 技能的起卦实现。"""
import contextlib
import datetime
import io
import json
import os
import sys
from pathlib import Path

root = os.environ.get(
    "ENGINE_ROOT", "/Users/yym/Downloads/trae_projects/紫薇命数"
)
scripts = Path(root) / ".trae" / "skills" / "meihua-yishu" / "scripts"
sys.path.insert(0, str(scripts))

import iching_divination as m  # noqa: E402

buffer = io.StringIO()
with contextlib.redirect_stdout(buffer):
    result = m.calc_hexagram_from_datetime(datetime.datetime.now())
print(json.dumps(result, ensure_ascii=False))
