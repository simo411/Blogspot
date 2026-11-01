import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Blog } from './api';

export const keys = {
  blogs: ['blogs'] as const,
  blog: (id: number) => ['blogs', id] as const,
};

export function useBlogs() {
  return useQuery({ queryKey: keys.blogs, queryFn: ({ signal }) => api.listBlogs(signal) });
}

export function useBlog(id: number) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: keys.blog(id),
    queryFn: ({ signal }) => api.getBlog(id, signal),
    enabled: Number.isInteger(id) && id > 0,
    // Show the post instantly if the feed already loaded it.
    initialData: () => queryClient.getQueryData<Blog[]>(keys.blogs)?.find((b) => b.id === id),
  });
}

export function useCreateBlog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.createBlog,
    onSuccess: (blog) => {
      queryClient.setQueryData(keys.blog(blog.id), blog);
      void queryClient.invalidateQueries({ queryKey: keys.blogs });
    },
  });
}

export function useDeleteBlog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.deleteBlog,
    onSuccess: (_, id) => {
      queryClient.setQueryData<Blog[]>(keys.blogs, (old) => old?.filter((b) => b.id !== id));
      queryClient.removeQueries({ queryKey: keys.blog(id) });
    },
  });
}
