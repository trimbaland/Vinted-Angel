package app.vintedangel;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.net.ConnectivityManager;
import java.util.Calendar;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Android repeats the main job about every 15 minutes, the shortest gap it allows, including after a restart.
 * For quicker checks, each one also books a single extra job a few minutes later. If that is ever lost, the main job picks up again.
 */
public final class CheckJob extends JobService {
    private static final int ID = 1;

    static boolean isOn(Context c) { return c.getSystemService(JobScheduler.class).getPendingJob(ID) != null; }

    static void on(Context c) {
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(ID, new ComponentName(c, CheckJob.class))
            .setPeriodic(15 * 60000).setPersisted(true).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    static void off(Context c) { for (int id = ID; id <= ID + 2; id++) c.getSystemService(JobScheduler.class).cancel(id); }

    /** Two ids take turns, because booking a job under the id that is finishing would cancel it. */
    private static void bookNext(Context c, int finished) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        int next = finished == ID + 1 ? ID + 2 : ID + 1, every = 10;
        boolean quiet = true;
        try {
            JSONObject s = new JSONObject(Store.load(c, "settings"));
            every = s.optInt("every", 10);
            quiet = s.optBoolean("quiet", true);
        } catch (JSONException e) { /* Nothing saved yet, so keep the usual settings. */ }
        boolean asleep = quiet && Calendar.getInstance().get(Calendar.HOUR_OF_DAY) < 7;
        boolean metered = c.getSystemService(ConnectivityManager.class).isActiveNetworkMetered();
        boolean booked = (finished != ID + 1 && jobs.getPendingJob(ID + 1) != null) || (finished != ID + 2 && jobs.getPendingJob(ID + 2) != null);
        if (!isOn(c) || every >= 15 || asleep || metered || booked) return;
        jobs.schedule(new JobInfo.Builder(next, new ComponentName(c, CheckJob.class))
            .setMinimumLatency(every * 60000L).setOverrideDeadline(every * 60000L + 120000).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override public boolean onStartJob(JobParameters p) {
        Hunter.run(this, false, () -> { jobFinished(p, false); bookNext(this, p.getJobId()); });
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) { Hunter.cancel(); return false; }
}
