use std::future::{Future, poll_fn};
use std::pin::Pin;
use std::task::Poll;

pub type Work<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

pub async fn all<T>(work: Vec<Work<'_, T>>) -> Vec<T> {
    let mut open: Vec<_> = work.into_iter().map(Some).collect();
    let mut done: Vec<Option<T>> = open.iter().map(|_| None).collect();
    poll_fn(move |context| {
        for (place, result) in open.iter_mut().zip(&mut done) {
            if let Some(future) = place
                && let Poll::Ready(value) = future.as_mut().poll(context)
            {
                (*place, *result) = (None, Some(value));
            }
        }
        if open.iter().all(Option::is_none) { Poll::Ready(done.drain(..).flatten().collect()) } else { Poll::Pending }
    })
    .await
}
