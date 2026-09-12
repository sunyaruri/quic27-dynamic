FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY predict_server.py .
# model.onnx + model_meta.json are mounted at /model (see docker-compose)
ENV MODEL=/model/model.onnx META=/model/model_meta.json RSSI_THRESHOLD=-85 PORT=8088
EXPOSE 8088
ENTRYPOINT ["python", "predict_server.py"]
