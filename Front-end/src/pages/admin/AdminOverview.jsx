import { useQuery } from "@tanstack/react-query";
import { Building2, ExternalLink, ShieldCheck, UsersRound } from "lucide-react";
import { useState } from "react";

import { EmptyState, MetricCard, StatusPill } from "../../components/ui";
import { platformService } from "../../services/platformService";

const djangoAdminUrl =
  import.meta.env.VITE_DJANGO_ADMIN_URL || "http://localhost:8001/admin/";

export default function AdminOverview() {
  const [search, setSearch] = useState("");
  const overview = useQuery({
    queryKey: ["platform-overview"],
    queryFn: platformService.overview,
  });
  const users = useQuery({
    queryKey: ["platform-users", search],
    queryFn: () => platformService.users(search ? { search } : {}),
  });

  if (overview.isLoading) {
    return <p className="loading-copy">Loading platform operations…</p>;
  }
  if (overview.isError) {
    return (
      <EmptyState
        title="Platform data could not load"
        copy="Refresh the page or check your superuser session."
      />
    );
  }

  const { metrics, venues } = overview.data;
  const cards = [
    ["Registered users", metrics.users, "All account types", "emerald"],
    ["Venues", metrics.active_venues, `${metrics.venues} total`, "blue"],
    [
      "Bookings",
      metrics.bookings.total,
      `${metrics.bookings.today} today`,
      "violet",
    ],
    ["Pending review", metrics.bookings.pending, "Awaiting managers", "amber"],
  ];

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">Platform operations</p>
          <h2>One view across FutsalHub.</h2>
          <p>
            Live platform metrics are shown here. Use Django Admin for
            privileged edits, user administration, and audit-safe record
            changes.
          </p>
        </div>
        <a
          className="button button-dark"
          href={djangoAdminUrl}
          target="_blank"
          rel="noreferrer"
        >
          Open Django Admin <ExternalLink size={16} />
        </a>
      </div>

      <div className="metric-grid admin-metric-grid">
        {cards.map(([label, value, trend, tone]) => (
          <MetricCard
            key={label}
            label={label}
            value={value}
            trend={trend}
            tone={tone}
          />
        ))}
      </div>

      <div className="dashboard-grid-two">
        <section className="dashboard-card">
          <div className="card-heading">
            <div>
              <p className="eyebrow">Venue governance</p>
              <h3>Recently updated venues</h3>
            </div>
            <Building2 size={21} />
          </div>
          <div className="compact-list">
            {venues.map((venue) => (
              <div key={venue.id}>
                <div>
                  <strong>{venue.name}</strong>
                  <span>
                    {venue.city} · {venue.court_count} courts
                  </span>
                </div>
                <StatusPill status={venue.is_active ? "active" : "inactive"}>
                  {venue.is_active ? "Live" : "Inactive"}
                </StatusPill>
              </div>
            ))}
          </div>
        </section>

        <section className="dashboard-card admin-callout">
          <ShieldCheck size={30} />
          <p className="eyebrow">Access boundary</p>
          <h3>Global records stay protected.</h3>
          <p>
            This dashboard is limited to Django superusers. Venue managers only
            see their own venue data in the manager workspace.
          </p>
        </section>
      </div>

      <section className="dashboard-card">
        <div className="card-heading">
          <div>
            <p className="eyebrow">People</p>
            <h3>Recent accounts</h3>
          </div>
          <UsersRound size={21} />
        </div>
        <label className="search-control">
          <span className="sr-only">Search accounts</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search username or email"
          />
        </label>
        {users.isLoading ? (
          <p className="loading-copy">Loading accounts…</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {users.data?.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <strong>{user.username}</strong>
                      <br />
                      <small>{user.email}</small>
                    </td>
                    <td>{user.is_superuser ? "Superuser" : user.role}</td>
                    <td>
                      <StatusPill
                        status={user.is_active ? "active" : "inactive"}
                      >
                        {user.is_active ? "Active" : "Inactive"}
                      </StatusPill>
                    </td>
                    <td>{new Date(user.date_joined).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
