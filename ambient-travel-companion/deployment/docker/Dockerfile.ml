FROM python:3.11-slim
WORKDIR /app
COPY apps/ml-service/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir fastapi uvicorn[standard] pydantic httpx numpy scipy scikit-learn python-dotenv
COPY apps/ml-service ./
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
