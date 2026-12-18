import { Duration } from 'aws-cdk-lib';
import { ComparisonOperator, TreatMissingData, type Metric } from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import type { IFunction } from 'aws-cdk-lib/aws-lambda';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import type { IQueue } from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';

export interface MonitoringProps {
  /** Without one, the alarms only change state. */
  alertEmail?: string;
  deadLetterQueue: IQueue;
  validatorFunction: IFunction;
}

/** Sends an email when a job ends up in the dead-letter queue or the Lambda fails. */
export class Monitoring extends Construct {
  private readonly topic: Topic;

  constructor(scope: Construct, id: string, props: MonitoringProps) {
    super(scope, id);

    this.topic = new Topic(this, 'Alerts', { displayName: 'FileFlow alerts' });
    if (props.alertEmail) this.topic.addSubscription(new EmailSubscription(props.alertEmail));

    const period = Duration.minutes(1);
    this.alarmAboveZero(
      'DeadLetterQueueNotEmpty',
      'A job failed every attempt and is in the dead-letter queue',
      props.deadLetterQueue.metricApproximateNumberOfMessagesVisible({
        period,
        statistic: 'Maximum',
      }),
    );
    this.alarmAboveZero(
      'ValidatorErrors',
      'The upload validator Lambda failed',
      props.validatorFunction.metricErrors({ period }),
    );
  }

  private alarmAboveZero(id: string, alarmDescription: string, metric: Metric) {
    metric
      .createAlarm(this, id, {
        alarmDescription,
        threshold: 0,
        comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
        evaluationPeriods: 1,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      })
      .addAlarmAction(new SnsAction(this.topic));
  }
}
