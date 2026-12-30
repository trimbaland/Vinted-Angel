package app.vintedangel;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Android wakes this about every 15 minutes, the shortest gap it allows, including after a restart. */
public final class CheckJob extends JobService {
    private static final int ID = 1;

    static boolean isOn(Context c) { return c.getSystemService(JobScheduler.class).getPendingJob(ID) != null; }

    static void on(Context c) {
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(ID, new ComponentName(c, CheckJob.class))
            .setPeriodic(15 * 60000).setPersisted(true).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    static void off(Context c) { c.getSystemService(JobScheduler.class).cancel(ID); }

    @Override public boolean onStartJob(JobParameters p) {
        Hunter.run(this, false, () -> jobFinished(p, false));
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) { Hunter.cancel(); return false; }
}
