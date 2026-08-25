FROM docker.m.daocloud.io/library/python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -i https://pypi.tuna.tsinghua.edu.cn/simple --trusted-host pypi.tuna.tsinghua.edu.cn --no-cache-dir -r requirements.txt
COPY . .
RUN chmod +x entrypoint.sh \
    && mkdir -p /app/data \
    && python3 create_reference_db.py
EXPOSE 3402
EXPOSE 50222/udp
ENTRYPOINT ["./entrypoint.sh"]
