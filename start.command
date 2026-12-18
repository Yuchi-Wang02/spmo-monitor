#!/bin/zsh
# 双击即可启动：进入项目目录，用项目自带的虚拟环境运行服务
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ]; then
  echo "第一次运行：正在创建虚拟环境并安装依赖……"
  python3 -m venv .venv && .venv/bin/python -m pip install -q -r requirements.txt
fi
.venv/bin/python server.py
