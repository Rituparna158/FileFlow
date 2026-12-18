import { CfnOutput, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { CfnBudget } from 'aws-cdk-lib/aws-budgets';
import { Repository, TagMutability } from 'aws-cdk-lib/aws-ecr';
import type { Construct } from 'constructs';

const MONTHLY_BUDGET_USD = 20;

export interface FoundationStackProps extends StackProps {
  /** Left out locally, where nothing costs money. */
  alertEmail?: string;
}

/** What must exist before the app: a budget alert and a place to push the Docker images. */
export class FoundationStack extends Stack {
  readonly apiRepository: Repository;
  readonly workerRepository: Repository;

  constructor(scope: Construct, id: string, { alertEmail, ...props }: FoundationStackProps = {}) {
    super(scope, id, props);

    if (alertEmail) this.createBudget(alertEmail);
    this.apiRepository = this.createRepository('Api');
    this.workerRepository = this.createRepository('Worker');
  }

  private createBudget(email: string) {
    const emailWhen = (notificationType: 'ACTUAL' | 'FORECASTED', threshold: number) => ({
      notification: {
        notificationType,
        comparisonOperator: 'GREATER_THAN',
        threshold,
        thresholdType: 'PERCENTAGE',
      },
      subscribers: [{ subscriptionType: 'EMAIL', address: email }],
    });

    new CfnBudget(this, 'MonthlyBudget', {
      budget: {
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount: MONTHLY_BUDGET_USD, unit: 'USD' },
      },
      notificationsWithSubscribers: [emailWhen('ACTUAL', 50), emailWhen('FORECASTED', 100)],
    });
  }

  private createRepository(name: 'Api' | 'Worker'): Repository {
    const repository = new Repository(this, `${name}Repository`, {
      repositoryName: `fileflow-${name.toLowerCase()}`,
      // A commit tag must always mean the same image
      imageTagMutability: TagMutability.IMMUTABLE,
      imageScanOnPush: true,
      lifecycleRules: [{ maxImageCount: 5 }],
      removalPolicy: RemovalPolicy.DESTROY,
      emptyOnDelete: true,
    });
    new CfnOutput(this, `${name}RepositoryUri`, { value: repository.repositoryUri });
    return repository;
  }
}
