# Encrypted MongoDB backups

This repository's scheduled GitHub Actions job creates a compressed
`mongodump` archive, encrypts it with age before it leaves the runner, and
uploads it to S3 using GitHub's short-lived AWS OIDC credentials. The API's
MongoDB credential is not reused: use a separate Atlas database user with
read-only access to the production database.

## One-time setup

1. Enable Atlas automated backups on the production cluster. Atlas Flex is
   currently advertised at $0.011/hour (up to $30/month); verify backup
   availability for your selected region and cluster in the Atlas dashboard
   before relying on it. Atlas Dedicated starts at $56.94/month on the pricing
   page checked for this run.
2. Create a private S3 bucket in a nearby region (for example
   `ap-southeast-1`). Block all public access, enable bucket versioning, and
   configure a lifecycle rule to expire the backup prefix after your chosen
   retention period. S3 charges vary by storage, requests, region, and
   retrieval.
3. Generate an age recipient/key pair on a trusted machine:

   ```sh
   age-keygen -o buyza-backup.agekey
   age-keygen -y buyza-backup.agekey
   ```

   Keep the private `buyza-backup.agekey` in an offline password manager or
   similarly protected recovery location. Do not commit it or upload it to
   GitHub. Put only the printed public `age1...` recipient into the GitHub
   `production` environment variable `BACKUP_AGE_RECIPIENT`.

4. Configure an AWS IAM OIDC provider and a role trusted only by this
   repository's `production` GitHub environment. Grant the role only
   `s3:PutObject` on the backup prefix and the minimum bucket metadata
   permissions required by the AWS CLI. Do not create long-lived AWS access
   keys for the workflow. Restrict the GitHub environment to the protected
   production branch and require approval for deployments where appropriate.
5. Add these values to the GitHub `production` environment:

   - **Secret:** `BACKUP_MONGO_URI` — a least-privilege read-only Atlas
     connection string naming the production database.
   - **Variables:** `BACKUP_AGE_RECIPIENT`, `AWS_BACKUP_BUCKET`, `AWS_REGION`,
     `AWS_ROLE_TO_ASSUME`, and optional `BACKUP_S3_PREFIX` (defaults to
     `buyza`).

The workflow runs weekly at 20:15 UTC Sunday (01:45 Monday in Sri Lanka) and
can also be started with **Actions → Encrypted database backup → Run workflow**.
The first successful upload should be verified in S3. GitHub does not manage
the S3 lifecycle policy; configure and test that separately.

## Manual backup

Install MongoDB Database Tools and age, then set `BACKUP_MONGO_URI`,
`BACKUP_AGE_RECIPIENT`, and `BACKUP_ARCHIVE_PATH` in your private shell
environment. Run `node server/scripts/create-backup.js`. The script streams
`mongodump` directly through age, writes the temporary MongoDB config with
owner-only permissions, removes it on exit, and never writes an unencrypted
archive to disk.

## Restore test

Restore only into a temporary Atlas cluster, never over production:

```sh
aws s3 cp s3://YOUR_BUCKET/YOUR_PREFIX/BACKUP.archive.age - \
  | age --decrypt --identity /secure/path/buyza-backup.agekey \
  | mongorestore --uri "$RESTORE_MONGO_URI" --archive --gzip
```

Set `RESTORE_MONGO_URI` privately to the temporary cluster and confirm the
target database name before running. Compare collection counts for users,
products, and orders, inspect representative records, exercise a read-only
catalog request, and record restore duration. Do not use `--drop` against a
production URI. Delete the temporary cluster only after recording the result.

Atlas automatic backups and the encrypted S3 copy are independent safeguards;
neither is considered proven until a restore test succeeds.
