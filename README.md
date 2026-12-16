# FileFlow

A small file-processing platform on AWS. Upload a PDF, PNG or JPG from a web dashboard, and a background worker creates a thumbnail (images) or extracts the page count and metadata (PDFs).

## Planned stack

- **Frontend:** React, TypeScript, Vite
- **API and worker:** Node.js, TypeScript, ECS Fargate
- **Messaging:** S3 events, EventBridge, Lambda, SQS with a dead-letter queue
- **Data:** S3, DynamoDB
- **Infrastructure:** AWS CDK v2
- **Local development:** Docker Compose and Floci

