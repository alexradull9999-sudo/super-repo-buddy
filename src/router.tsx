import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { captureCampaign } from "./lib/campaign";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  if (typeof window !== "undefined") {
    captureCampaign(window.location.search);
    router.subscribe("onResolved", ({ toLocation }) => captureCampaign(toLocation.searchStr));
  }

  return router;
};
